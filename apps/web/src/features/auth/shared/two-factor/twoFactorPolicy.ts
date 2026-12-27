export const TWO_FACTOR_ISSUER = "Hvelv";

/** Two-factor management without a password (passkey or email code). */
export const PASSWORDLESS_2FA_MANAGEMENT = true as const;

export const TRUST_DEVICE_MAX_AGE_SEC = 60 * 60 * 24;

export const TWO_FACTOR_MAX_AGE_SEC = 600;

export const TWO_FACTOR_COOKIE_NAME = "two_factor";
export const TRUST_DEVICE_COOKIE_NAME = "trust_device";

export const ENROLLMENT_MAX_AGE_SEC = 60 * 60;

/** Admin-issued lost-authenticator recovery code lifetime. */
export const RECOVERY_CODE_EXPIRY_SEC = 60 * 60;

export const INCOMPLETE_ENROLLMENT_CODES = {
  alreadyEnabled: "ALREADY_ENABLED",
  noEnrollment: "NO_ENROLLMENT",
  enrollmentExpired: "ENROLLMENT_EXPIRED",
  enrollmentCorrupt: "ENROLLMENT_CORRUPT",
} as const;

export const TWO_FACTOR_RATE_LIMITS = {
  verify: { window: 60, max: 5 },
  manage: { window: 60, max: 5 },
} as const;

export const TRUST_DEVICE_MAX_AGE_DAYS =
  TRUST_DEVICE_MAX_AGE_SEC / (60 * 60 * 24);
