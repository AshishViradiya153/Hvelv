export function normalizeAuthCode(code: string): string {
  return code.trim().toUpperCase().replace(/-/g, "_");
}

export interface BetterAuthError {
  message?: string | undefined;
  code?: string | undefined;
  status?: number | undefined;
}

const TWO_FACTOR_SESSION_CODES = new Set([
  "INVALID_TWO_FACTOR_COOKIE",
  "TWO_FACTOR_NOT_ENABLED",
  "TOTP_NOT_ENABLED",
  "TOTP_CHALLENGE_EXPIRED",
  "SESSION_EXPIRED",
  "SESSION_NOT_FRESH",
  "PLEASE_RESTART_THE_PROCESS",
]);

const TWO_FACTOR_USER_ERROR_CODES = new Set([
  "INVALID_TWO_FACTOR_CODE",
  "INVALID_CODE",
  "INVALID_BACKUP_CODE",
  "INVALID_RECOVERY_CODE",
  "INVALID_TOTP_CODE",
  "TOTP_CODE_REUSED",
]);

export function isBetterAuthError(error: unknown): error is BetterAuthError {
  return (
    typeof error === "object" &&
    error !== null &&
    ("message" in error || "code" in error)
  );
}

export function authErrorCode(error: unknown, fallback: string): string {
  return isBetterAuthError(error) && error.code ? error.code : fallback;
}

export function is2faSessionError(error: unknown): boolean {
  if (!isBetterAuthError(error)) return false;
  if (error.code) {
    const code = normalizeAuthCode(error.code);
    if (TWO_FACTOR_USER_ERROR_CODES.has(code)) return false;
    if (TWO_FACTOR_SESSION_CODES.has(code)) return true;
  }
  if (error.status === 401 || error.status === 403) return true;
  return false;
}

export function isEmailNotVerifiedError(error: unknown): boolean {
  if (!isBetterAuthError(error)) return false;
  if (!error.code) return false;
  return normalizeAuthCode(error.code) === "EMAIL_NOT_VERIFIED";
}
