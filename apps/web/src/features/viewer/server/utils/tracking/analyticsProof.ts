import "server-only";

import type { NextRequest, NextResponse } from "next/server";

import { scopedSecret } from "@/features/auth/server";
import { isProduction } from "@/lib/env/envAccessors";
import {
  hasTokenShape,
  parseSignedToken,
  signTokenPayload,
} from "@/lib/utils/crypto/signedToken";

/** Mint the opened document id for dataroom doc opens - not
 * `link.documentId` (null on DATAROOM_LINK). */

export type AnalyticsProofPayload = {
  v: 1;
  linkId: string;
  viewId: string;
  viewerId?: string | undefined;
  documentId?: string | undefined;
  dataroomId?: string | undefined;
  groupId?: string | undefined;
  organizationId?: string | undefined;
  versionNumber?: number | undefined;
  /** Link policy at mint time; a policy change revokes the proof.
   * Required: hashless (pre-policy-binding) proofs are no longer accepted. */
  policyHash: string;
  exp: number;
};

const ANALYTICS_PROOF_TTL_SEC = 12 * 60 * 60;

const ANALYTICS_PROOF_PREFIX = "hv_ap_";

/** Scope proof cookies per link; a global cookie clobbers concurrent tabs. */
export function analyticsProofCookieName(linkId: string): string {
  return `${ANALYTICS_PROOF_PREFIX}${linkId}`;
}

/** A cookie must never outlive the capability token it carries. */
export function proofCookieMaxAge(
  expSeconds: number,
  nowSeconds: number,
): number {
  if (!Number.isFinite(expSeconds) || !Number.isFinite(nowSeconds)) return 0;
  return Math.max(0, Math.floor(expSeconds) - Math.floor(nowSeconds));
}

function getProofSecret(): string {
  return scopedSecret("analytics-proof:v1");
}

export type AnalyticsProofContext = {
  linkId: string;
  viewId: string;
  viewerId?: string | null | undefined;
  documentId?: string | null | undefined;
  dataroomId?: string | null | undefined;
  groupId?: string | null | undefined;
  organizationId?: string | null | undefined;
  versionNumber?: number | undefined;
  policyHash: string;
};

export function mintAnalyticsProof(input: AnalyticsProofContext): string {
  const payload: AnalyticsProofPayload = {
    v: 1,
    linkId: input.linkId,
    viewId: input.viewId,
    ...(input.viewerId ? { viewerId: input.viewerId } : {}),
    ...(input.documentId ? { documentId: input.documentId } : {}),
    ...(input.dataroomId ? { dataroomId: input.dataroomId } : {}),
    ...(input.groupId ? { groupId: input.groupId } : {}),
    ...(input.organizationId ? { organizationId: input.organizationId } : {}),
    ...(input.versionNumber !== undefined
      ? { versionNumber: input.versionNumber }
      : {}),
    policyHash: input.policyHash,
    exp: Math.floor(Date.now() / 1000) + ANALYTICS_PROOF_TTL_SEC,
  };

  return signTokenPayload(payload, getProofSecret());
}

export function writeAnalyticsProofCookie(
  response: NextResponse,
  token: string,
  opts?: { partitioned?: boolean | undefined },
): void {
  const verified = verifyAnalyticsProof(token);
  const exp = verified.ok ? verified.payload.exp : null;
  const maxAge =
    exp === null
      ? ANALYTICS_PROOF_TTL_SEC
      : proofCookieMaxAge(exp, Math.floor(Date.now() / 1000));
  const name = verified.ok
    ? analyticsProofCookieName(verified.payload.linkId)
    : ANALYTICS_PROOF_PREFIX;
  response.cookies.set(
    name,
    token,
    opts?.partitioned
      ? {
          path: "/",
          httpOnly: true,
          secure: true,
          sameSite: "none" as const,
          partitioned: true,
          maxAge,
        }
      : {
          path: "/",
          httpOnly: true,
          secure: isProduction(),
          sameSite: "lax" as const,
          maxAge,
        },
  );
}

/** Cookie max-age for an existing token: never outlives its exp. */
export function analyticsProofCookieMaxAge(token: string): number {
  const payload = parseSignedToken(token, getProofSecret());
  const exp =
    payload && typeof (payload as AnalyticsProofPayload).exp === "number"
      ? (payload as AnalyticsProofPayload).exp
      : null;
  return exp === null
    ? ANALYTICS_PROOF_TTL_SEC
    : proofCookieMaxAge(exp, Math.floor(Date.now() / 1000));
}

/** Mint the proof and set it as the HttpOnly analytics-proof cookie. */
export function setAnalyticsProofCookie(
  response: NextResponse,
  ctx: AnalyticsProofContext,
  opts?: { partitioned?: boolean | undefined },
): void {
  writeAnalyticsProofCookie(response, mintAnalyticsProof(ctx), opts);
}

/** Expire the proof: the browser must not keep presenting it. */
export function clearAnalyticsProofCookie(
  response: NextResponse,
  linkId: string,
  opts?: { partitioned?: boolean | undefined },
): void {
  response.cookies.set(
    analyticsProofCookieName(linkId),
    "",
    opts?.partitioned
      ? {
          path: "/",
          httpOnly: true,
          secure: true,
          sameSite: "none" as const,
          partitioned: true,
          maxAge: 0,
        }
      : {
          path: "/",
          httpOnly: true,
          secure: isProduction(),
          sameSite: "lax" as const,
          maxAge: 0,
        },
  );
}

export function readAnalyticsFromRequest(
  request: NextRequest,
  linkId: string,
): AnalyticsProofPayload | null {
  const token = request.cookies.get(analyticsProofCookieName(linkId))?.value;
  if (!token) return null;
  const result = verifyAnalyticsProof(token);
  return result.ok && result.payload.linkId === linkId ? result.payload : null;
}

export function readAnalyticsFromCookies(
  cookieStore: { get: (name: string) => { value: string } | undefined },
  linkId: string,
): AnalyticsProofPayload | null {
  const token = cookieStore.get(analyticsProofCookieName(linkId))?.value;
  if (!token) return null;
  const result = verifyAnalyticsProof(token);
  return result.ok && result.payload.linkId === linkId ? result.payload : null;
}

export function verifyAnalyticsProof(
  token: string,
):
  | { ok: true; payload: AnalyticsProofPayload }
  | { ok: false; reason: "bad_signature" | "malformed" | "expired" } {
  const payload = parseSignedToken(token, getProofSecret());
  if (!payload) return { ok: false, reason: "bad_signature" };

  if (
    !hasTokenShape(payload) ||
    typeof (payload as Partial<AnalyticsProofPayload>).viewId !== "string" ||
    typeof (payload as Partial<AnalyticsProofPayload>).policyHash !==
      "string" ||
    !(payload as Partial<AnalyticsProofPayload>).policyHash
  ) {
    return { ok: false, reason: "malformed" };
  }
  const typed = payload as AnalyticsProofPayload;

  if (typed.exp <= Math.floor(Date.now() / 1000)) {
    return { ok: false, reason: "expired" };
  }

  return { ok: true, payload: typed };
}
