import "server-only";

import type { NextRequest, NextResponse } from "next/server";

import { canonicalEmail } from "@hvelv/shared/lib/recipientEmails";

import { setHttpOnlyCookie } from "@/lib/api/httpOnlyCookie";
import { VIEW_ASSET_TTL_SEC } from "@/lib/constants/viewerAsset";
import { scopedSecret } from "@/lib/crypto/scopedSecret";
import {
  hasTokenShape,
  parseSignedToken,
  signTokenPayload,
} from "@/lib/utils/crypto/signedToken";

export type ViewAssetTokenPayload = {
  v: 1;
  linkId: string;
  viewId?: string | undefined;
  userId?: string | undefined;
  documentId?: string | undefined;
  versionId?: string | undefined;
  scope?: "agreement" | undefined;
  policyHash?: string | undefined;
  viewerEmail?: string | undefined;
  /** Identity was proven (live session or verified Viewer), not claimed. */
  emailVerified?: boolean | undefined;
  exp: number;
};

export { VIEW_ASSET_TTL_SEC };

export const VIEW_ASSET_CACHE_CONTROL = `private, max-age=${VIEW_ASSET_TTL_SEC}, must-revalidate`;

export const WATERMARK_CACHE_CONTROL = "private, no-cache";

/** Agreement grants live in their own cookie: sharing `hv_at_` with regular
 * asset tokens let one tab overwrite the other's credential. */
export function viewAssetCookieName(
  linkId: string,
  scope?: "agreement" | undefined,
): string {
  return scope === "agreement" ? `hv_ag_at_${linkId}` : `hv_at_${linkId}`;
}

function getSigningSecret(): string {
  return scopedSecret("view-asset-token:v1");
}

function signPayload(payload: ViewAssetTokenPayload): string {
  return signTokenPayload(payload, getSigningSecret());
}

export function createViewAssetToken(input: {
  linkId: string;
  viewId?: string | undefined;
  userId?: string | undefined;
  documentId?: string | null | undefined;
  versionId?: string | null | undefined;
  scope?: "agreement" | undefined;
  policyHash?: string | null | undefined;
  viewerEmail?: string | null | undefined;
  emailVerified?: boolean | undefined;
  ttlSeconds?: number | undefined;
}): string {
  const ttlSeconds = Math.min(
    input.ttlSeconds ?? VIEW_ASSET_TTL_SEC,
    VIEW_ASSET_TTL_SEC,
  );
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;

  const payload: ViewAssetTokenPayload = {
    v: 1,
    linkId: input.linkId,
    ...(input.viewId ? { viewId: input.viewId } : {}),
    ...(input.userId ? { userId: input.userId } : {}),
    ...(input.documentId ? { documentId: input.documentId } : {}),
    ...(input.versionId ? { versionId: input.versionId } : {}),
    ...(input.scope ? { scope: input.scope } : {}),
    ...(input.policyHash ? { policyHash: input.policyHash } : {}),
    ...(input.viewerEmail?.trim()
      ? { viewerEmail: canonicalEmail(input.viewerEmail) }
      : {}),
    ...(input.emailVerified ? { emailVerified: true } : {}),
    exp,
  };

  return signPayload(payload);
}

export function setViewAssetCookie(
  response: NextResponse,
  linkId: string,
  token: string,
  maxAgeSec: number = VIEW_ASSET_TTL_SEC,
  opts?: {
    partitioned?: boolean | undefined;
    scope?: "agreement" | undefined;
  },
): void {
  setHttpOnlyCookie(
    response,
    viewAssetCookieName(linkId, opts?.scope),
    token,
    maxAgeSec,
    opts,
  );
}

export function extractViewAssetToken(
  request: NextRequest,
  linkId: string,
  scope?: "agreement" | undefined,
): string | null {
  const auth = request.headers.get("authorization");
  if (auth && auth.length > 7 && auth.slice(0, 7).toLowerCase() === "bearer ") {
    const bearer = auth.slice(7).trim();
    if (bearer) return bearer;
  }

  const scoped = scope
    ? request.cookies.get(viewAssetCookieName(linkId, scope))?.value.trim()
    : null;
  if (scoped) return scoped;
  // Legacy fallback: a token minted before the scope split is still in the
  // shared cookie, and the verify step rejects it where it is not allowed.
  return request.cookies.get(viewAssetCookieName(linkId))?.value.trim() ?? null;
}

export function verifyViewAssetToken(input: {
  token: string;
  expectedLinkId: string;
}):
  | { ok: true; payload: ViewAssetTokenPayload }
  | {
      ok: false;
      reason: "malformed" | "bad_signature" | "expired" | "wrong_link";
    } {
  const parsed = parseSignedToken(input.token, getSigningSecret());
  if (!parsed) return { ok: false, reason: "bad_signature" };

  if (!hasTokenShape(parsed)) {
    return { ok: false, reason: "malformed" };
  }
  const payload = parsed as ViewAssetTokenPayload;

  // Agreement-scope tokens prove the recipient by email alone (the accept
  // route treats a non-empty viewerEmail as identity); preview tokens and
  // regular asset tokens must carry a view or user.
  const agreementIdentity =
    payload.scope === "agreement" &&
    typeof payload.viewerEmail === "string" &&
    payload.viewerEmail.trim() !== "";
  if (
    !agreementIdentity &&
    (!payload.viewId || payload.viewId.trim() === "") &&
    (!payload.userId || payload.userId.trim() === "")
  ) {
    return { ok: false, reason: "malformed" };
  }

  if (payload.linkId !== input.expectedLinkId) {
    return { ok: false, reason: "wrong_link" };
  }

  const now = Math.floor(Date.now() / 1000);
  if (payload.exp <= now) {
    return { ok: false, reason: "expired" };
  }

  return { ok: true, payload };
}
