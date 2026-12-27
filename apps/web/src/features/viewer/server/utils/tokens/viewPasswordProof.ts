import "server-only";

import type { NextRequest, NextResponse } from "next/server";

import { canonicalEmail } from "@hvelv/shared/lib/recipientEmails";

import { hashToken, scopedSecret, verifyLinkPwd } from "@/features/auth/server";
import {
  clearCounter,
  countWithin,
} from "@/features/viewer/server/utils/tokens/viewCounters";
import { isProduction } from "@/lib/env/envAccessors";
import { secureEqual } from "@/lib/utils/crypto/secureEqual";
import {
  hasTokenShape,
  parseSignedToken,
  signTokenPayload,
} from "@/lib/utils/crypto/signedToken";

type ViewPasswordProofPayload = {
  v: 1;
  linkId: string;
  email?: string | undefined;
  passwordFingerprint: string;
  exp: number;
};

export function passwordFingerprint(
  storedPassword: string | null | undefined,
): string {
  return storedPassword ? hashToken(storedPassword) : "";
}

function getSigningSecret(): string {
  return scopedSecret("view-password-proof:v1");
}

function signPayload(payload: ViewPasswordProofPayload): string {
  return signTokenPayload(payload, getSigningSecret());
}

function normalizeEmailOrUndefined(
  email: string | null | undefined,
): string | undefined {
  const canonical = typeof email === "string" ? canonicalEmail(email) : "";
  return canonical.length > 0 ? canonical : undefined;
}

function viewPasswordCookieName(linkId: string): string {
  return `h_vpp_${hashToken(linkId)}`;
}

const PASSWORD_PROOF_MAX_TTL_SEC = 10 * 60;

function proofTtlSeconds(input: { ttlSeconds?: number | undefined }): number {
  const requested = input.ttlSeconds ?? PASSWORD_PROOF_MAX_TTL_SEC;
  return Math.min(
    Math.max(1, Math.floor(requested)),
    PASSWORD_PROOF_MAX_TTL_SEC,
  );
}

export function setViewPasswordCookie(
  response: NextResponse,
  input: {
    linkId: string;
    email?: string | null | undefined;
    ttlSeconds?: number | undefined;
    passwordFingerprint?: string | undefined;
    partitioned?: boolean | undefined;
  },
): NextResponse {
  response.cookies.set(
    viewPasswordCookieName(input.linkId),
    createViewPasswordProof(input),
    input.partitioned
      ? {
          httpOnly: true,
          secure: true,
          sameSite: "none" as const,
          partitioned: true,
          path: "/api/",
          maxAge: proofTtlSeconds(input),
        }
      : {
          httpOnly: true,
          secure: isProduction(),
          sameSite: "lax" as const,
          path: "/api/",
          maxAge: proofTtlSeconds(input),
        },
  );
  return response;
}

/** Lets OTP send/resend skip re-sending the password over the wire. */
function hasViewPasswordProof(
  request: NextRequest,
  input: {
    linkId: string;
    email?: string | null | undefined;
    passwordFingerprint?: string | undefined;
  },
): boolean {
  const token = request.cookies
    .get(viewPasswordCookieName(input.linkId))
    ?.value.trim();
  if (!token) return false;
  return verifyViewPasswordProof({
    token,
    expectedLinkId: input.linkId,
    expectedEmail: input.email,
    expectedPasswordFingerprint: input.passwordFingerprint,
  }).ok;
}

export type PasswordGate =
  | { ok: true }
  | {
      ok: false;
      code: "AUTH_PASSWORD_REQUIRED" | "AUTH_PASSWORD_INVALID";
      message: string;
      status: 400 | 403 | 429;
    };

/** Per link, since the per-IP limit is rotatable; a correct password clears the counter,
 * so guessing only is throttled. */
const PASSWORD_MAX_FAILURES = 20;
const PASSWORD_FAILURE_WINDOW_SEC = 15 * 60;
const PASSWORD_COUNTER_SCOPE = "password";

export async function gateViewPassword(input: {
  request: NextRequest;
  linkId: string;
  email?: string | null | undefined;
  password?: string | null | undefined;
  linkPassword: string;
}): Promise<PasswordGate> {
  const typedPassword = input.password?.trim() ?? "";

  if (typedPassword) {
    const isPasswordValid = await verifyLinkPwd(
      typedPassword,
      input.linkPassword,
    );
    if (isPasswordValid) {
      await clearCounter(PASSWORD_COUNTER_SCOPE, input.linkId);
      return { ok: true };
    }
    const counted = await countWithin(
      PASSWORD_COUNTER_SCOPE,
      input.linkId,
      PASSWORD_MAX_FAILURES,
      PASSWORD_FAILURE_WINDOW_SEC,
      { failClosed: true },
    );
    if (!counted.allowed) {
      return {
        ok: false,
        code: "AUTH_PASSWORD_INVALID",
        message: "Too many attempts. Try again later.",
        status: 429,
      };
    }
    return {
      ok: false,
      code: "AUTH_PASSWORD_INVALID",
      message: "Invalid password.",
      status: 403,
    };
  }

  if (
    hasViewPasswordProof(input.request, {
      linkId: input.linkId,
      email: input.email,
      passwordFingerprint: passwordFingerprint(input.linkPassword),
    })
  ) {
    return { ok: true };
  }

  return {
    ok: false,
    code: "AUTH_PASSWORD_REQUIRED",
    message: "Password is required.",
    status: 400,
  };
}

function createViewPasswordProof(input: {
  linkId: string;
  email?: string | null | undefined;
  ttlSeconds?: number | undefined;
  passwordFingerprint?: string | undefined;
}): string {
  const ttlSeconds = proofTtlSeconds(input);
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload: ViewPasswordProofPayload = {
    v: 1,
    linkId: input.linkId,
    ...(normalizeEmailOrUndefined(input.email)
      ? { email: normalizeEmailOrUndefined(input.email) }
      : {}),
    passwordFingerprint: input.passwordFingerprint ?? "",
    exp,
  };
  return signPayload(payload);
}

function verifyViewPasswordProof(input: {
  token: string;
  expectedLinkId: string;
  expectedEmail?: string | null | undefined;
  expectedPasswordFingerprint?: string | undefined;
}):
  | { ok: true; payload: ViewPasswordProofPayload }
  | {
      ok: false;
      reason:
        | "malformed"
        | "bad_signature"
        | "expired"
        | "wrong_link"
        | "wrong_email"
        | "stale_password";
    } {
  const parts = input.token.split(".");
  if (parts.length !== 2) return { ok: false, reason: "malformed" };
  if (!parts[0] || !parts[1]) return { ok: false, reason: "malformed" };

  const parsed = parseSignedToken(input.token, getSigningSecret());
  if (!parsed) return { ok: false, reason: "bad_signature" };

  if (!hasTokenShape(parsed)) {
    return { ok: false, reason: "malformed" };
  }
  const payload = parsed as ViewPasswordProofPayload;

  if (payload.linkId !== input.expectedLinkId) {
    return { ok: false, reason: "wrong_link" };
  }

  const now = Math.floor(Date.now() / 1000);
  if (payload.exp <= now) {
    return { ok: false, reason: "expired" };
  }

  // A proof issued against a different password is void: rotating the
  // password has to take effect immediately, not when the cookie expires.
  if (
    !secureEqual(
      payload.passwordFingerprint,
      input.expectedPasswordFingerprint ?? "",
    )
  ) {
    return { ok: false, reason: "stale_password" };
  }

  const expectedEmail = normalizeEmailOrUndefined(input.expectedEmail);
  if (expectedEmail) {
    const tokenEmail = normalizeEmailOrUndefined(payload.email);
    if (!tokenEmail || tokenEmail !== expectedEmail) {
      return { ok: false, reason: "wrong_email" };
    }
  }

  return { ok: true, payload };
}
