import "server-only";

import { cookies } from "next/headers";
import type { NextRequest, NextResponse } from "next/server";

import { scopedSecret } from "@/features/auth/server";
import { DATAROOM_SESSION_COOKIE } from "@/features/datarooms/server";
import { COLLECT_SESSION_COOKIE } from "@/features/sharing/server";
import { viewAssetCookieName } from "@/features/viewer/server/utils/tokens/viewAssetToken.ts";
import { clearViewSessionCookie } from "@/features/viewer/server/utils/tokens/viewSessionToken.ts";
import { clearAnalyticsProofCookie } from "@/features/viewer/server/utils/tracking/analyticsProof.ts";
import {
  clearHttpOnlyCookie,
  setHttpOnlyCookie,
} from "@/lib/api/httpOnlyCookie";
import {
  parseExpiringToken,
  signTokenPayload,
} from "@/lib/utils/crypto/signedToken";

const PREVIEW_COOKIE = "hvelv_link_preview";
const PREVIEW_COOKIE_SCOPE = "link-preview-cookie:v1";

const PREVIEW_PENDING_COOKIE = "hvelv_link_preview_pending";
const PREVIEW_PENDING_SCOPE = "link-preview-pending:v1";
const PREVIEW_PENDING_TTL_SEC = 10 * 60;

const PREVIEW_TTL_SEC = 60 * 60;

export type PendingPreview = {
  linkId: string;
  token: string;
  exp: number;
};

export function isPlausiblePreviewToken(
  token: string | null | undefined,
): token is string {
  return Boolean(
    token &&
    token.length >= 8 &&
    token.length <= 128 &&
    /^[A-Za-z0-9_-]+$/.test(token),
  );
}

function buildPendingCookieValue(
  pending: PendingPreview,
  secret: string,
): string {
  return signTokenPayload({ v: 1, ...pending }, secret);
}

function parsePendingCookieValue(
  value: string | null | undefined,
  secret: string,
  nowMs: number = Date.now(),
): PendingPreview | null {
  const payload = parseExpiringToken(value, secret, nowMs);
  if (
    !payload ||
    typeof payload["linkId"] !== "string" ||
    !isPlausiblePreviewToken(payload["token"] as string | null)
  ) {
    return null;
  }
  return {
    linkId: payload["linkId"],
    token: payload["token"] as string,
    exp: payload.exp,
  };
}

export async function readPendingPreviewCookie(): Promise<PendingPreview | null> {
  const store = await cookies();
  return parsePendingCookieValue(
    store.get(PREVIEW_PENDING_COOKIE)?.value,
    scopedSecret(PREVIEW_PENDING_SCOPE),
  );
}

export function setPendingPreviewCookie(
  response: NextResponse,
  linkId: string,
  token: string,
): void {
  const exp = Math.floor(Date.now() / 1000) + PREVIEW_PENDING_TTL_SEC;
  setHttpOnlyCookie(
    response,
    PREVIEW_PENDING_COOKIE,
    buildPendingCookieValue(
      { linkId, token, exp },
      scopedSecret(PREVIEW_PENDING_SCOPE),
    ),
    PREVIEW_PENDING_TTL_SEC,
  );
}

export function clearPendingPreviewCookie(response: NextResponse): void {
  clearHttpOnlyCookie(response, PREVIEW_PENDING_COOKIE);
}

function buildPreviewCookieValue(
  linkId: string,
  exp: number,
  secret: string,
  userId?: string | null | undefined,
): string {
  return signTokenPayload(
    { v: 1, linkId, exp, ...(userId ? { userId } : {}) },
    secret,
  );
}

function parsePreviewCookie(
  value: string | null | undefined,
  linkId: string,
  secret: string,
  nowMs: number = Date.now(),
): Record<string, unknown> | null {
  const payload = parseExpiringToken(value, secret, nowMs);
  if (!payload || payload["linkId"] !== linkId) return null;
  return payload;
}

function isPreviewCookieValid(
  value: string | null | undefined,
  linkId: string,
  secret: string,
  nowMs: number = Date.now(),
): boolean {
  return parsePreviewCookie(value, linkId, secret, nowMs) !== null;
}

function previewSecret(): string {
  return scopedSecret(PREVIEW_COOKIE_SCOPE);
}

function setPreviewCookie(
  response: NextResponse,
  linkId: string,
  userId?: string | null | undefined,
): void {
  const value = buildPreviewCookieValue(
    linkId,
    Math.floor(Date.now() / 1000) + PREVIEW_TTL_SEC,
    previewSecret(),
    userId,
  );
  setHttpOnlyCookie(response, PREVIEW_COOKIE, value, PREVIEW_TTL_SEC);
}

function clearPreviewCookie(response: NextResponse): void {
  clearHttpOnlyCookie(response, PREVIEW_COOKIE);
}

export function syncPreviewCookie(
  response: NextResponse,
  linkId: string,
  isPreview: boolean,
  userId?: string | null | undefined,
): void {
  if (isPreview) {
    setPreviewCookie(response, linkId, userId);
  } else {
    clearPreviewCookie(response);
  }
}

/** Preserve the exchange-issued expiry; only a validated exchange refreshes it. */
export function ensurePreviewCookie(
  response: NextResponse,
  request: NextRequest,
  linkId: string,
  isPreview: boolean,
  userId?: string | null | undefined,
): void {
  if (!isPreview) {
    clearPreviewCookie(response);
    return;
  }
  if (isLinkPreview(request, linkId)) {
    const cookieUserId = previewCookieUserIdFromRequest(request, linkId);
    if (!userId || cookieUserId === userId) return;
  }
  setPreviewCookie(response, linkId, userId);
}

export function previewCookieUserIdFromRequest(
  request: NextRequest,
  linkId: string,
): string | null {
  const payload = parsePreviewCookie(
    request.cookies.get(PREVIEW_COOKIE)?.value,
    linkId,
    previewSecret(),
  );
  const userId = payload?.["userId"];
  return typeof userId === "string" && userId ? userId : null;
}

export function isLinkPreview(request: NextRequest, linkId: string): boolean {
  return isPreviewCookieValid(
    request.cookies.get(PREVIEW_COOKIE)?.value,
    linkId,
    previewSecret(),
  );
}

/** Server-action cookie-store variant of the preview check. */
export function isPreviewCookieFor(
  cookieStore: { get: (name: string) => { value: string } | undefined },
  linkId: string,
): boolean {
  return isPreviewCookieValid(
    cookieStore.get(PREVIEW_COOKIE)?.value,
    linkId,
    previewSecret(),
  );
}

/** Drop every credential a real visit leaves behind; a preview must not inherit its rights. */
export function clearVisitCredentials(
  response: NextResponse,
  linkId: string,
  opts?: { partitioned?: boolean | undefined },
): void {
  clearViewSessionCookie(response, linkId, opts);
  clearAnalyticsProofCookie(response, linkId, opts);
  clearHttpOnlyCookie(response, DATAROOM_SESSION_COOKIE, opts);
  clearHttpOnlyCookie(response, viewAssetCookieName(linkId), opts);
  clearHttpOnlyCookie(response, viewAssetCookieName(linkId, "agreement"), opts);
  clearHttpOnlyCookie(response, COLLECT_SESSION_COOKIE, opts);
}
