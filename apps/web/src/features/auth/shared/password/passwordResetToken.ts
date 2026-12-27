import { AFTER_PASSWORD_RESET_PARAM } from "@/features/auth/shared/core/authRoutes.ts";
import { safeRedirectPath } from "@/features/auth/shared/flows/safeRedirect.ts";

const TOKEN_MIN_LEN = 16;
const TOKEN_MAX_LEN = 512;
const TOKEN_PATTERN = /^[a-zA-Z0-9._-]+$/;

export type ResetLink = {
  token: string;
  afterPasswordReset?: string | undefined;
};

export function isValidResetToken(token: string): boolean {
  return (
    typeof token === "string" &&
    token.length >= TOKEN_MIN_LEN &&
    token.length <= TOKEN_MAX_LEN &&
    TOKEN_PATTERN.test(token)
  );
}

/** Reset params from the email-link query; never stored in web storage. */
export function parseResetParams(params: URLSearchParams): ResetLink | null {
  const token = params.get("token");
  if (!token || !isValidResetToken(token)) return null;

  const afterRaw = params.get(AFTER_PASSWORD_RESET_PARAM);
  const afterPasswordReset = afterRaw
    ? (safeRedirectPath(afterRaw) ?? undefined)
    : undefined;

  return { token, afterPasswordReset };
}
