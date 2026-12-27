import { contentScopeForRole } from "@/features/auth";

import "server-only";

import { db, readVerification, verificationId } from "@hvelv/db";

import { getServerSession, hashToken } from "@/features/auth/server";
import { isDocumentAccessible } from "@/lib/api/documentOwnership";
import { getActorRoleForUser } from "@/lib/api/roleHolders";
import { getNodeDataRoomId, roomVisibleToActor } from "@/lib/api/roomExclusion";
import { secureEqual } from "@/lib/utils/crypto/secureEqual";

type LinkPreviewTokenError =
  "no_session" | "user_mismatch" | "forbidden" | "invalid" | "expired";

export type PreviewToken =
  | { ok: true; userId: string; documentId: string | null }
  | {
      ok: false;
      error: LinkPreviewTokenError;
      verificationId?: string | undefined;
    };

/** A team member may preview a link if they can see its room/document (when it has one). */
export async function memberCanPreview(opts: {
  organizationId: string;
  userId: string;
  dataRoomId: string | null | undefined;
  documentId?: string | null | undefined;
  fileRequestNodeId?: string | null | undefined;
  fileRequestDataRoomNodeId?: string | null | undefined;
  actorPromise?: ReturnType<typeof getActorRoleForUser> | undefined;
}): Promise<boolean> {
  const actor = await (opts.actorPromise ??
    getActorRoleForUser(db, opts.organizationId, opts.userId).catch(
      () => null,
    ));
  if (!actor) return false;
  if (opts.dataRoomId) {
    return roomVisibleToActor(opts.dataRoomId, {
      userId: opts.userId,
      scope: contentScopeForRole(actor),
    });
  }
  if (opts.documentId) {
    return isDocumentAccessible({
      organizationId: opts.organizationId,
      documentId: opts.documentId,
      userId: opts.userId,
      scope: contentScopeForRole(actor),
    });
  }
  // Room collect links: destination room visibility governs.
  if (opts.fileRequestDataRoomNodeId) {
    const targetRoomId = await getNodeDataRoomId(
      opts.fileRequestDataRoomNodeId,
    );
    return targetRoomId
      ? roomVisibleToActor(targetRoomId, {
          userId: opts.userId,
          scope: contentScopeForRole(actor),
        })
      : true;
  }
  // destination folder's links (mirrors getLink/loadLink).
  return true;
}

export async function verifyLinkPreviewToken(opts: {
  linkId: string;
  organizationId: string;
  previewToken: string;
  expectedUserId?: string | null | undefined;
}): Promise<PreviewToken> {
  const [session, hashedToken] = await Promise.all([
    getServerSession(),
    Promise.resolve(hashToken(opts.previewToken)),
  ]);

  if (!session) {
    return { ok: false, error: "no_session" };
  }

  const userId = session.user.id;

  if (opts.expectedUserId && opts.expectedUserId !== userId) {
    return { ok: false, error: "user_mismatch" };
  }

  const verificationLogicalId = `${opts.linkId}:${userId}`;
  const actorPromise = getActorRoleForUser(
    db,
    opts.organizationId,
    userId,
  ).catch(() => null);
  const [verification, link] = await Promise.all([
    readVerification(db, "linkPreview", verificationLogicalId),
    db.query.Link.findFirst({
      columns: {
        dataRoomId: true,
        documentId: true,
        fileRequestNodeId: true,
        fileRequestDataRoomNodeId: true,
      },
      where: { id: opts.linkId, organizationId: opts.organizationId },
    }),
  ]);

  if (
    !(await memberCanPreview({
      organizationId: opts.organizationId,
      userId,
      dataRoomId: link?.dataRoomId,
      documentId: link?.documentId,
      fileRequestNodeId: link?.fileRequestNodeId,
      fileRequestDataRoomNodeId: link?.fileRequestDataRoomNodeId,
      actorPromise,
    }))
  ) {
    return { ok: false, error: "forbidden" };
  }

  if (!verification || !secureEqual(verification.value, hashedToken)) {
    return { ok: false, error: "invalid" };
  }

  if (new Date() > verification.expiresAt) {
    const identifier = verificationId("linkPreview", verificationLogicalId);
    const expiredRow = await db.query.Verification.findFirst({
      columns: { id: true },
      where: { identifier },
    });
    return {
      ok: false,
      error: "expired",
      verificationId: expiredRow?.id,
    };
  }

  return { ok: true, userId, documentId: link?.documentId ?? null };
}
