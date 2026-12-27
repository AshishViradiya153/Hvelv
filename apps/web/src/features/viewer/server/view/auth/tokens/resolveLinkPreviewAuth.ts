import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { db, eq } from "@hvelv/db";
import { Verification } from "@hvelv/db/schema";

import {
  loadLinkPolicy,
  policyHash,
} from "@/features/viewer/server/session/resolveSession";
import { createViewAssetToken } from "@/features/viewer/server/utils/tokens/viewAssetToken";
import {
  memberCanPreview,
  verifyLinkPreviewToken,
  type PreviewToken,
} from "@/features/viewer/server/view/auth/tokens/verifyLinkPreviewToken";
import { isLinkPreview } from "@/features/viewer/server/view/links/access/linkPreviewCookie";

type LinkPreviewAuthSuccess = {
  ok: true;
  userId: string;
  viewAssetToken: string | null;
};

type LinkPreviewAuthFailure = {
  ok: false;
  response: NextResponse;
};

export type PreviewAuth = LinkPreviewAuthSuccess | LinkPreviewAuthFailure;

async function previewVersionClaim(
  documentId: string | null | undefined,
  linkId: string,
  organizationId: string,
) {
  if (documentId === undefined) {
    const link = await db.query.Link.findFirst({
      columns: { documentId: true },
      where: { id: linkId, organizationId },
    });
    documentId = link?.documentId ?? null;
  }
  if (!documentId) return { documentId: null, versionId: null };
  const version = await db.query.DocumentVersion.findFirst({
    columns: { id: true },
    where: {
      documentId,
      isPrimary: true,
    },
  });
  return { documentId, versionId: version?.id ?? null };
}

async function previewAuthError(
  result: Extract<PreviewToken, { ok: false }>,
): Promise<NextResponse> {
  if (result.error === "no_session") {
    return NextResponse.json(
      { message: "You need to be logged in to preview the link." },
      { status: 401 },
    );
  }
  if (result.error === "user_mismatch" || result.error === "forbidden") {
    return NextResponse.json(
      { message: "You don't have permission to access this content." },
      { status: 403 },
    );
  }
  if (result.error === "expired" && result.verificationId) {
    await db
      .delete(Verification)
      .where(eq(Verification.id, result.verificationId))
      .catch((error: unknown) => {
        console.error("Failed to delete expired preview token:", error);
      });
    return NextResponse.json(
      { message: "Preview token has expired." },
      { status: 401 },
    );
  }
  return NextResponse.json(
    { message: "Invalid or expired preview token." },
    { status: 401 },
  );
}

export async function resolveLinkPreviewAuth(opts: {
  linkId: string;
  organizationId: string;
  previewToken: string;
  expectedUserId?: string | null | undefined;
  mintViewAssetToken?: boolean | undefined;
}): Promise<PreviewAuth> {
  const result = await verifyLinkPreviewToken({
    linkId: opts.linkId,
    organizationId: opts.organizationId,
    previewToken: opts.previewToken,
    expectedUserId: opts.expectedUserId,
  });

  if (!result.ok) {
    return {
      ok: false,
      response: await previewAuthError(result),
    };
  }

  const viewAssetToken: string | null = null;

  return { ok: true, userId: result.userId, viewAssetToken };
}

/** Preview clients must prove intent; an expired session must not become a real visit. */
export function previewIntentDenied(opts: {
  request: NextRequest;
  linkId: string;
  previewIntent: boolean | undefined;
  previewToken: string | null | undefined;
}): NextResponse | null {
  if (opts.previewIntent !== true || opts.previewToken) return null;
  if (isLinkPreview(opts.request, opts.linkId)) return null;
  return NextResponse.json(
    { message: "Preview session expired." },
    { status: 401 },
  );
}

/** Re-check membership/room visibility for the signed preview cookie. */
export async function resolvePreviewCookieAuth(opts: {
  linkId: string;
  organizationId: string;
  userId: string | null | undefined;
  dataRoomId?: string | null | undefined;
  /** User bound into the signed preview cookie, when the cookie carries one. */
  previewCookieUserId?: string | null | undefined;
  /** Whether a preview cookie is present at all (distinguishes an unbound
   * cookie from the cookie-absent session-member path). */
  previewCookiePresent?: boolean | undefined;
}): Promise<PreviewAuth> {
  // A cookie minted for another user must not preview as this session,
  // even when both users are org members. An unbound cookie is refused:
  // re-run the preview exchange to get a bound one.
  if (
    (opts.previewCookieUserId && opts.previewCookieUserId !== opts.userId) ||
    (opts.previewCookiePresent && !opts.previewCookieUserId)
  ) {
    return {
      ok: false,
      response: NextResponse.json(
        { message: "You don't have permission to access this content." },
        { status: 403 },
      ),
    };
  }
  if (!opts.userId) {
    return {
      ok: false,
      response: NextResponse.json(
        { message: "You need to be logged in to preview the link." },
        { status: 401 },
      ),
    };
  }

  const previewLink = await db.query.Link.findFirst({
    columns: {
      dataRoomId: true,
      documentId: true,
      fileRequestNodeId: true,
      fileRequestDataRoomNodeId: true,
    },
    where: { id: opts.linkId, organizationId: opts.organizationId },
  });
  if (
    !(await memberCanPreview({
      organizationId: opts.organizationId,
      userId: opts.userId,
      dataRoomId: previewLink?.dataRoomId ?? opts.dataRoomId,
      documentId: previewLink?.documentId,
      fileRequestNodeId: previewLink?.fileRequestNodeId,
      fileRequestDataRoomNodeId: previewLink?.fileRequestDataRoomNodeId,
    }))
  ) {
    return {
      ok: false,
      response: NextResponse.json(
        { message: "You don't have permission to access this content." },
        { status: 403 },
      ),
    };
  }

  const [claim, policy] = await Promise.all([
    previewVersionClaim(undefined, opts.linkId, opts.organizationId),
    loadLinkPolicy(opts.linkId, opts.organizationId),
  ]);
  if (!policy) {
    return {
      ok: false,
      response: NextResponse.json(
        { message: "Preview policy is unavailable." },
        { status: 403 },
      ),
    };
  }
  return {
    ok: true,
    userId: opts.userId,
    viewAssetToken: createViewAssetToken({
      linkId: opts.linkId,
      userId: opts.userId,
      documentId: claim.documentId,
      versionId: claim.versionId,
      policyHash: policyHash(policy),
    }),
  };
}
