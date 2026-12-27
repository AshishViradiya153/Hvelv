import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { db, verificationId } from "@hvelv/db";
import { APP_VERIFICATION_PREDICATE, Verification } from "@hvelv/db/schema";

import { hashToken } from "@/features/auth/server/utils/signing";
import { loadDocEnforcementFlags } from "@/features/sharing/server/permissions/nodePermWrite";
import {
  policyHash,
  type LinkPolicy,
} from "@/features/viewer/server/session/resolveSession";
import {
  createViewAssetToken,
  setViewAssetCookie,
  verifyViewAssetToken,
  VIEW_ASSET_TTL_SEC,
} from "@/features/viewer/server/utils/tokens/viewAssetToken";
import {
  createViewSessionToken,
  readViewSessionToken,
  setViewSessionCookie,
  VIEW_SESSION_TTL_SEC,
} from "@/features/viewer/server/utils/tokens/viewSessionToken";
import { groupAccessStillValid } from "@/features/viewer/server/view/auth/gate/authorizeDataroomGroup";
import { isLinkPreview } from "@/features/viewer/server/view/links/access/linkPreviewCookie";
import { ApiError } from "@/lib/api/errors";
import { isPartitionedEmbedContext } from "@/lib/api/httpOnlyCookie";
import { noStoreJson } from "@/lib/api/noStoreJson";
import { secureEqual } from "@/lib/utils/crypto/secureEqual";

type AssetLink = LinkPolicy & {
  dataRoomId: string | null;
  documentId: string | null;
  audienceType: string | null | undefined;
  groupId: string | null | undefined;
};

export async function tryBootstrapViewSession({
  request,
  linkId,
  link,
  organizationId,
  body,
}: {
  request: NextRequest;
  linkId: string;
  link: AssetLink;
  organizationId: string;
  body: { assetToken?: string | undefined; documentId?: string | undefined };
}): Promise<NextResponse | null> {
  if (isLinkPreview(request, linkId)) return null;
  if (readViewSessionToken(request, linkId)) return null;
  const bodyClaims = body.assetToken
    ? verifyViewAssetToken({ token: body.assetToken, expectedLinkId: linkId })
    : null;
  if (!bodyClaims?.ok || !bodyClaims.payload.viewId) return null;

  // Refuse tokens minted under an older link policy; remint then 401s.
  const currentPolicyHash = policyHash(link);
  if (
    !bodyClaims.payload.policyHash ||
    !secureEqual(bodyClaims.payload.policyHash, currentPolicyHash)
  ) {
    return null;
  }

  // Single-use exchange: a leaked asset token must not be redeemable
  // twice (the 23h anchor would otherwise make it renewable).
  const presentedToken = body.assetToken;
  if (!presentedToken) return null;
  const claimed = await db
    .insert(Verification)
    .values({
      identifier: verificationId(
        "viewAssetBootstrap",
        hashToken(presentedToken),
      ),
      value: "1",
      expiresAt: new Date(bodyClaims.payload.exp * 1000),
    })
    .onConflictDoNothing({
      target: Verification.identifier,
      where: APP_VERIFICATION_PREDICATE,
    })
    .returning({ id: Verification.id });
  if (claimed.length === 0) return null;

  const view = await db.query.View.findFirst({
    columns: { id: true, documentId: true, viewerId: true, viewedAt: true },
    where: { id: bodyClaims.payload.viewId, linkId, isArchived: false },
  });
  if (!view) return null;

  const anchorExpSec =
    Math.floor(view.viewedAt.getTime() / 1000) + VIEW_SESSION_TTL_SEC;
  const nowSec = Math.floor(Date.now() / 1000);
  if (anchorExpSec <= nowSec) return null;

  const bootstrapAllowed = await groupAccessStillValid({
    audienceType: link.audienceType,
    groupId: link.groupId,
    viewerId: view.viewerId,
    organizationId,
  });
  if (!bootstrapAllowed) {
    return noStoreJson(
      {
        error: {
          code: "forbidden",
          message: "You don't have permission to access this content.",
        },
      },
      { status: 403 },
    );
  }

  const sessionDocumentId = view.documentId ?? link.documentId;
  const tokenDocumentId = bodyClaims.payload.documentId ?? null;
  if (tokenDocumentId && tokenDocumentId !== sessionDocumentId) return null;
  if (sessionDocumentId) {
    const docRow = await db.query.document.findFirst({
      columns: {
        id: true,
        downloadOnly: true,
        isArchived: true,
        status: true,
        deletedAt: true,
      },
      where: { id: sessionDocumentId, organizationId },
    });
    if (
      !docRow ||
      docRow.isArchived ||
      docRow.status !== "active" ||
      docRow.deletedAt !== null
    ) {
      return null;
    }
    // Mirror the remint path: a room-bound mint needs live placement +
    // canView, not just org existence of the document.
    if (link.dataRoomId) {
      const linkRow = await db.query.Link.findFirst({
        columns: { allowDownload: true },
        where: { id: linkId, organizationId },
      });
      const enforcement = await loadDocEnforcementFlags(db, {
        dataRoomId: link.dataRoomId,
        documentId: sessionDocumentId,
        linkId,
        audienceType:
          link.audienceType === "GROUP" || link.audienceType === "TEAM"
            ? link.audienceType
            : "GENERAL",
        groupId: link.audienceType === "GROUP" ? (link.groupId ?? null) : null,
        linkAllowDownload: linkRow?.allowDownload ?? false,
        downloadOnly: docRow.downloadOnly,
        isPreview: false,
      });
      if (!enforcement.placed || !enforcement.effective.canView) return null;
    }
  }

  const requestedDocumentId = body.documentId ?? sessionDocumentId;
  if (sessionDocumentId && requestedDocumentId !== sessionDocumentId) {
    throw new ApiError({
      code: "forbidden",
      message: "Document is not part of this view session",
    });
  }

  // Room view with an arbitrary body documentId: same placement + canView
  // enforcement as the remint route (sessionDocumentId-less mints).
  let orgVerifiedDocumentId = sessionDocumentId;
  if (!sessionDocumentId && link.dataRoomId && requestedDocumentId) {
    const docRow = await db.query.document.findFirst({
      columns: {
        id: true,
        downloadOnly: true,
        isArchived: true,
        status: true,
        deletedAt: true,
      },
      where: { id: requestedDocumentId, organizationId },
    });
    if (
      !docRow ||
      docRow.isArchived ||
      docRow.status !== "active" ||
      docRow.deletedAt !== null
    ) {
      return null;
    }
    const linkRow = await db.query.Link.findFirst({
      columns: { allowDownload: true },
      where: { id: linkId, organizationId },
    });
    const enforcement = await loadDocEnforcementFlags(db, {
      dataRoomId: link.dataRoomId,
      documentId: requestedDocumentId,
      linkId,
      audienceType:
        link.audienceType === "GROUP" || link.audienceType === "TEAM"
          ? link.audienceType
          : "GENERAL",
      groupId: link.audienceType === "GROUP" ? (link.groupId ?? null) : null,
      linkAllowDownload: linkRow?.allowDownload ?? false,
      downloadOnly: docRow.downloadOnly,
      isPreview: false,
    });
    if (!enforcement.placed || !enforcement.effective.canView) return null;
    orgVerifiedDocumentId = requestedDocumentId;
  }

  const versionDocumentId = orgVerifiedDocumentId;
  const primaryVersion = versionDocumentId
    ? await db.query.DocumentVersion.findFirst({
        columns: { id: true },
        where: { documentId: versionDocumentId, isPrimary: true },
      })
    : null;
  if (sessionDocumentId && !primaryVersion) {
    return null;
  }
  // Version moved since the body token minted: bootstrap still succeeds
  // (fresh token below) but flags the change so the client reloads its
  // payload instead of pairing new bytes with stale metadata.
  const versionChanged = Boolean(
    sessionDocumentId &&
    primaryVersion &&
    bodyClaims.payload.versionId &&
    bodyClaims.payload.versionId !== primaryVersion.id,
  );

  const next = createViewAssetToken({
    linkId,
    viewId: view.id,
    documentId: requestedDocumentId ?? null,
    versionId: primaryVersion?.id ?? bodyClaims.payload.versionId,
    policyHash: currentPolicyHash,
  });
  const fresh = createViewSessionToken({
    linkId,
    viewId: view.id,
    organizationId,
    policyHash: currentPolicyHash,
    expiresAtSec: anchorExpSec,
  });
  const response = noStoreJson({
    assetToken: next,
    expiresIn: VIEW_ASSET_TTL_SEC,
    versionChanged,
    versionId: primaryVersion?.id ?? null,
  });
  const partitioned = isPartitionedEmbedContext(request);
  setViewSessionCookie(response, linkId, fresh, anchorExpSec - nowSec, {
    partitioned,
  });
  setViewAssetCookie(response, linkId, next, undefined, { partitioned });
  return response;
}
