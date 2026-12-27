import "server-only";

import type { NextRequest, NextResponse } from "next/server";

import { db } from "@hvelv/db";

import { scopedSecret } from "@/lib/crypto/scopedSecret";
import { isProduction } from "@/lib/env/envAccessors";
import { secureEqual } from "@/lib/utils/crypto/secureEqual";
import {
  hasTokenShape,
  parseSignedToken,
  signTokenPayload,
} from "@/lib/utils/crypto/signedToken";

export type ViewSessionTokenPayload = {
  v: 1;
  linkId: string;
  viewId: string;
  organizationId: string;
  /** Required: hashless (pre-policy-binding) session tokens are rejected. */
  policyHash: string;
  exp: number;
};

export const VIEW_SESSION_TTL_SEC = 23 * 60 * 60;

export function viewSessionCookieName(linkId: string): string {
  return `hv_vs_${linkId}`;
}

function getSigningSecret(): string {
  return scopedSecret("view-session-token:v1");
}

export type ViewSessionTokenContext = {
  linkId: string;
  viewId: string;
  organizationId: string;
  policyHash: string;
  /** Hard cap on exp (e.g. original-auth anchor for bootstrap remints). */
  expiresAtSec?: number | undefined;
};

export function createViewSessionToken(input: ViewSessionTokenContext): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: ViewSessionTokenPayload = {
    v: 1,
    linkId: input.linkId,
    viewId: input.viewId,
    organizationId: input.organizationId,
    policyHash: input.policyHash,
    exp: Math.min(
      now + VIEW_SESSION_TTL_SEC,
      input.expiresAtSec ?? Number.POSITIVE_INFINITY,
    ),
  };

  return signTokenPayload(payload, getSigningSecret());
}

/** The ONE freshness rule: session dies VIEW_SESSION_TTL_SEC after original authentication
 * (like hv_vs below) — a former 30-min cap expired search/download mid-session. */
export function isViewSessionFresh(
  viewedAt: Date | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!viewedAt) return false;
  return viewedAt.getTime() + VIEW_SESSION_TTL_SEC * 1000 > nowMs;
}

/** Absolute anchor: View.viewedAt + TTL. Every hv_vs mint caps here so remints cannot
 * extend a session indefinitely. */
export async function loadViewSessionAnchor(
  viewId: string,
): Promise<{ expiresAtSec: number; maxAgeSec: number } | null> {
  const view = await db.query.View.findFirst({
    columns: { viewedAt: true },
    where: { id: viewId },
  });
  if (!view) return null;
  const expiresAtSec =
    Math.floor(view.viewedAt.getTime() / 1000) + VIEW_SESSION_TTL_SEC;
  return {
    expiresAtSec,
    maxAgeSec: Math.max(0, expiresAtSec - Math.floor(Date.now() / 1000)),
  };
}

export function setViewSessionCookie(
  response: NextResponse,
  linkId: string,
  token: string,
  maxAgeSec: number = VIEW_SESSION_TTL_SEC,
  opts?: { partitioned?: boolean | undefined },
): void {
  response.cookies.set(
    viewSessionCookieName(linkId),
    token,
    opts?.partitioned
      ? {
          path: "/api/view",
          httpOnly: true,
          secure: true,
          sameSite: "none" as const,
          partitioned: true,
          maxAge: maxAgeSec,
        }
      : {
          path: "/api/view",
          httpOnly: true,
          secure: isProduction(),
          sameSite: "lax" as const,
          maxAge: maxAgeSec,
        },
  );
}

export function readViewSessionToken(
  request: NextRequest,
  linkId: string,
): string | null {
  return (
    request.cookies.get(viewSessionCookieName(linkId))?.value.trim() || null
  );
}

/** Expire the visit session: the browser must not keep presenting it. */
export function clearViewSessionCookie(
  response: NextResponse,
  linkId: string,
  opts?: { partitioned?: boolean | undefined },
): void {
  response.cookies.set(
    viewSessionCookieName(linkId),
    "",
    opts?.partitioned
      ? {
          path: "/api/view",
          httpOnly: true,
          secure: true,
          sameSite: "none" as const,
          partitioned: true,
          maxAge: 0,
        }
      : {
          path: "/api/view",
          httpOnly: true,
          secure: isProduction(),
          sameSite: "lax" as const,
          maxAge: 0,
        },
  );
}

export function verifyViewSessionToken(input: {
  token: string;
  expectedLinkId: string;
  expectedOrganizationId: string;
  /** When provided, a token minted under a different link policy is rejected. */
  expectedPolicyHash?: string | undefined;
}):
  | { ok: true; payload: ViewSessionTokenPayload }
  | {
      ok: false;
      reason:
        | "malformed"
        | "bad_signature"
        | "expired"
        | "wrong_link"
        | "wrong_org"
        | "policy_changed";
    } {
  const parsed = parseSignedToken(input.token, getSigningSecret());
  if (!parsed) return { ok: false, reason: "bad_signature" };
  if (!hasTokenShape(parsed)) return { ok: false, reason: "malformed" };

  const payload = parsed as ViewSessionTokenPayload;
  if (typeof payload.viewId !== "string" || !payload.viewId.trim()) {
    return { ok: false, reason: "malformed" };
  }
  if (
    typeof payload.organizationId !== "string" ||
    !payload.organizationId.trim()
  ) {
    return { ok: false, reason: "malformed" };
  }
  if (payload.linkId !== input.expectedLinkId) {
    return { ok: false, reason: "wrong_link" };
  }
  if (payload.organizationId !== input.expectedOrganizationId) {
    return { ok: false, reason: "wrong_org" };
  }
  if (
    typeof payload.policyHash !== "string" ||
    !payload.policyHash ||
    (input.expectedPolicyHash &&
      !secureEqual(payload.policyHash, input.expectedPolicyHash))
  ) {
    return { ok: false, reason: "policy_changed" };
  }
  if (payload.exp <= Math.floor(Date.now() / 1000)) {
    return { ok: false, reason: "expired" };
  }

  return { ok: true, payload };
}
