import {
  loadLinkPolicy,
  policyHash,
} from "@/features/viewer/server/session/resolveSession";
import {
  verifyViewAssetToken,
  VIEW_ASSET_CACHE_CONTROL,
} from "@/features/viewer/server/utils/tokens/viewAssetToken";
import { type ViewSession } from "@/features/viewer/server/view/auth/gate/viewDocumentAccess";
import { resolveLinkPreviewAuth } from "@/features/viewer/server/view/auth/tokens/resolveLinkPreviewAuth";
import { memberCanPreview } from "@/features/viewer/server/view/auth/tokens/verifyLinkPreviewToken";

import "server-only";

import { headers } from "next/headers";
import { NextResponse } from "next/server";

import { db } from "@hvelv/db";

import { getSessionByHeaders } from "@/features/auth/server/session/core/getSessionByHeaders";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { secureEqual } from "@/lib/utils/crypto/secureEqual";

const viewSelect = {
  documentId: true,
  dataRoomId: true,
  viewType: true,
  viewerId: true,
  viewerEmail: true,
  verified: true,
} as const;

async function loadView(
  linkId: string,
  viewId: string,
): Promise<ViewSession | null> {
  return (
    (await db.query.View.findFirst({
      columns: viewSelect,
      where: { id: viewId, linkId, isArchived: false },
    })) ?? null
  );
}

export type ViewAssetAuth = {
  isPreview: boolean;
  view: ViewSession | null;
  viewId: string | null;
};

type ViewAssetAuthOutcome =
  ({ ok: true } & ViewAssetAuth) | { ok: false; response: NextResponse };

const unauthorized = (message = "Unauthorized") =>
  ({
    ok: false,
    response: handleAndReturnError(
      new ApiError({ code: "unauthorized", message }),
    ),
  }) as const;

export function viewAssetCacheControl(isPreview: boolean): string {
  return isPreview ? "private, no-store" : VIEW_ASSET_CACHE_CONTROL;
}

async function previewerStillAllowed(
  linkId: string,
  userId: string,
): Promise<boolean> {
  const link = await db.query.Link.findFirst({
    columns: {
      organizationId: true,
      dataRoomId: true,
      documentId: true,
      fileRequestNodeId: true,
      fileRequestDataRoomNodeId: true,
    },
    where: { id: linkId },
  });
  return (
    link !== undefined &&
    (await memberCanPreview({
      organizationId: link.organizationId,
      userId,
      dataRoomId: link.dataRoomId,
      documentId: link.documentId,
      fileRequestNodeId: link.fileRequestNodeId,
      fileRequestDataRoomNodeId: link.fileRequestDataRoomNodeId,
    }))
  );
}

async function previewerAllowedWithSession(
  linkId: string,
  userId: string,
): Promise<boolean> {
  const [session, stillAllowed] = await Promise.all([
    getSessionByHeaders(await headers(), { authoritative: true }),
    previewerStillAllowed(linkId, userId),
  ]);
  return session?.user.id === userId && stillAllowed;
}

/** Authorize link viewer asset access from explicit tokens: HMAC assetToken (preferred) or
 * org previewToken — never a bare viewId. */
export async function authViewAssetTokens(opts: {
  linkId: string;
  organizationId: string | null;
  assetToken?: string | null | undefined;
  fallbackAssetToken?: string | null | undefined;
  previewToken?: string | null | undefined;
  expectedViewId?: string | null | undefined;
  expectedVersionId?: string | null | undefined;
  /** Precomputed from the caller's loaded link; skips the policy reload. */
  expectedPolicyHash?: string | null | undefined;
  allowAgreementToken?: boolean | undefined;
}): Promise<ViewAssetAuthOutcome> {
  const {
    linkId,
    organizationId,
    assetToken,
    fallbackAssetToken,
    previewToken,
    expectedViewId,
    expectedVersionId,
    expectedPolicyHash,
    allowAgreementToken = false,
  } = opts;

  if (assetToken) {
    const verified = verifyViewAssetToken({
      token: assetToken,
      expectedLinkId: linkId,
    });
    const candidate =
      verified.ok || !fallbackAssetToken || fallbackAssetToken === assetToken
        ? verified
        : verifyViewAssetToken({
            token: fallbackAssetToken,
            expectedLinkId: linkId,
          });

    if (!candidate.ok) {
      return unauthorized();
    }
    const payload = candidate.payload;

    if (payload.userId && payload.viewId) {
      return unauthorized();
    }

    if (
      expectedVersionId &&
      payload.versionId &&
      payload.versionId !== expectedVersionId
    ) {
      return {
        ok: false,
        response: handleAndReturnError(
          new ApiError({
            code: "unauthorized",
            message: "Document version changed",
            headers: { "X-View-Asset-Version": "stale" },
          }),
        ),
      };
    }

    // Policy-bound tokens only: every mint site binds policyHash, and
    // unbound tokens must not survive password/policy rotation (mirrors
    // authorizeAssetRequest's fail-closed rule).
    if (!payload.policyHash) {
      return unauthorized("This link's access changed. Sign in again.");
    }
    const currentPolicyHash = expectedPolicyHash
      ? expectedPolicyHash
      : await loadLinkPolicy(linkId, organizationId ?? undefined).then(
          (policy) => (policy ? policyHash(policy) : null),
        );
    if (
      !currentPolicyHash ||
      !secureEqual(payload.policyHash, currentPolicyHash)
    ) {
      return unauthorized("This link's access changed. Sign in again.");
    }

    if (payload.scope === "agreement" && !allowAgreementToken) {
      return unauthorized();
    }
    if (payload.scope === "agreement") {
      if (
        typeof payload.viewerEmail === "string" &&
        payload.viewerEmail.trim()
      ) {
        return { ok: true, isPreview: false, view: null, viewId: null };
      }
      if (!payload.userId) return unauthorized();
      if (!(await previewerAllowedWithSession(linkId, payload.userId))) {
        return unauthorized();
      }
      return { ok: true, isPreview: true, view: null, viewId: null };
    }

    if (payload.userId && !payload.viewId) {
      if (expectedViewId) {
        return unauthorized();
      }
      // Re-checked per use: removal or room exclusion applies before the token expires.
      if (!(await previewerAllowedWithSession(linkId, payload.userId))) {
        return unauthorized();
      }
      return { ok: true, isPreview: true, view: null, viewId: null };
    }

    if (payload.viewId) {
      if (expectedViewId && payload.viewId !== expectedViewId) {
        return unauthorized();
      }
      const view = await loadView(linkId, payload.viewId);
      if (!view) {
        return unauthorized();
      }
      return {
        ok: true,
        isPreview: false,
        view,
        viewId: payload.viewId,
      };
    }

    return unauthorized();
  }

  if (previewToken) {
    if (!organizationId) {
      return {
        ok: false,
        response: handleAndReturnError(
          new ApiError({
            status: 400,
            code: "bad_request",
            message: "Invalid link configuration",
          }),
        ),
      };
    }

    const preview = await resolveLinkPreviewAuth({
      linkId,
      organizationId,
      previewToken,
      mintViewAssetToken: false,
    });
    if (!preview.ok) {
      return { ok: false, response: preview.response };
    }

    return { ok: true, isPreview: true, view: null, viewId: null };
  }

  return {
    ok: false,
    response: handleAndReturnError(
      new ApiError({
        status: 401,
        code: "unauthorized",
        message: "Missing assetToken or previewToken",
      }),
    ),
  };
}
