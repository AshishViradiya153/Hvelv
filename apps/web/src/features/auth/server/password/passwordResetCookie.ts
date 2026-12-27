import "server-only";

import { cookies } from "next/headers";

import { scopedSecret } from "@/features/auth/server/utils/signing";
import { safeRedirectPath } from "@/features/auth/shared/flows/safeRedirect.ts";
import { isValidResetToken } from "@/features/auth/shared/password/passwordResetToken.ts";
import { cookieSecure } from "@/lib/env/envAccessors";
import {
  parseExpiringToken,
  signTokenPayload,
} from "@/lib/utils/crypto/signedToken";

const RESET_COOKIE = "hvelv_password_reset";
const RESET_SCOPE = "password-reset-cookie:v1";
const COOKIE_MAX_AGE_SEC = 60 * 60;

export type ResetCookie = {
  token: string;
  afterPasswordReset?: string | undefined;
};

function resetSecret(): string {
  return scopedSecret(RESET_SCOPE);
}

function resetCookieOptions(maxAge: number) {
  return {
    path: "/reset-password",
    maxAge,
    httpOnly: true,
    secure: cookieSecure(),
    sameSite: "lax" as const,
  };
}

function parseCookie(
  raw: string | undefined,
  nowMs: number = Date.now(),
): ResetCookie | null {
  const payload = parseExpiringToken(raw, resetSecret(), nowMs);
  if (!payload) return null;
  if (
    typeof payload["token"] !== "string" ||
    !isValidResetToken(payload["token"])
  ) {
    return null;
  }
  const afterPasswordReset =
    typeof payload["afterPasswordReset"] === "string"
      ? (safeRedirectPath(payload["afterPasswordReset"]) ?? undefined)
      : undefined;
  return { token: payload["token"], afterPasswordReset };
}

export async function readResetCookie(): Promise<ResetCookie | null> {
  const store = await cookies();
  return parseCookie(store.get(RESET_COOKIE)?.value);
}

export async function writeResetCookie(session: ResetCookie): Promise<boolean> {
  if (!isValidResetToken(session.token)) return false;

  const afterPasswordReset = session.afterPasswordReset
    ? (safeRedirectPath(session.afterPasswordReset) ?? undefined)
    : undefined;

  const exp = Math.floor(Date.now() / 1000) + COOKIE_MAX_AGE_SEC;
  const value = signTokenPayload(
    {
      v: 1,
      token: session.token,
      ...(afterPasswordReset ? { afterPasswordReset } : {}),
      exp,
    },
    resetSecret(),
  );

  const store = await cookies();
  store.set(RESET_COOKIE, value, resetCookieOptions(COOKIE_MAX_AGE_SEC));
  return true;
}

export async function clearResetCookie(): Promise<void> {
  const store = await cookies();
  store.set(RESET_COOKIE, "", resetCookieOptions(0));
}
