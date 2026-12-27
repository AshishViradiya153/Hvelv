import type { I18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import {
  isBetterAuthError,
  normalizeAuthCode,
} from "@/features/auth/shared/messages/betterAuthError.ts";

const betterAuthMessages = {
  generic: msg`Something went wrong. Please try again.`,
  tooManyAttempts: msg`Too many attempts. Please wait before trying again.`,
  invalidCredentials: msg`Invalid email or password.`,
  emailNotVerified: msg`Please verify your email address before signing in.`,
  accountLocked: msg`Your account has been locked. Please contact support.`,
  userAlreadyExists: msg`An account with this email already exists. Try logging in instead.`,
  invalidToken: msg`This link has expired or is invalid. Request a new one.`,
  oauthCancelled: msg`Sign in was cancelled.`,
  oauthSessionExpired: msg`Your sign-in session expired. Please try again.`,
  googleSignInFailed: msg`Google sign in failed. Please try again.`,
  linkedInSignInFailed: msg`LinkedIn sign in failed. Please try again.`,
  appleSignInFailed: msg`Apple sign in failed. Please try again.`,
  emailOtpFailed: msg`We couldn't complete the email code sign in. Please try again.`,
  invalidOtp: msg`That code is incorrect or expired. Check the latest email and try again.`,
  restartSignIn: msg`Something went wrong. Please start sign in again.`,
  invalidEmail: msg`Enter a valid email address.`,
  passwordTooShort: msg`Password must be at least 8 characters.`,
  passwordTooLong: msg`Password must be at most 128 characters.`,
  passwordTooWeak: msg`Password must include an uppercase letter, a lowercase letter, and a number.`,
  passwordReused: msg`Choose a different password than your current one.`,
  providerEmailMissing: msg`We couldn't get an email from this provider. Try another sign-in method.`,
  sessionExpired: msg`Your session expired. Please sign in again.`,
  signUpDisabled: msg`Email sign up isn't available. Try another method.`,
  invalidTwoFactorCode: msg`Invalid verification code. Try again.`,
  invalidBackupCode: msg`Invalid backup code. Try again.`,
  twoFactorSessionExpired: msg`2FA session expired. Sign in again.`,
  accountTemporarilyLocked: msg`Too many failed attempts. Try again in a few minutes.`,
  invalidPassword: msg`Incorrect password. Try again.`,
  lastPasskey: msg`Add a password or another passkey first.`,
  passkeyUserVerification: msg`Confirm with Face ID, Touch ID, or PIN.`,
  sessionNotFresh: msg`Sign in again.`,
  totpCodeReused: msg`This code has already been used. Wait for a new code.`,
} as const;

export function authErrorCodeMessage(code: string, i18n: I18n): string | null {
  const key = normalizeAuthCode(code);

  switch (key) {
    case "GOOGLE_ERROR":
      return i18n._(betterAuthMessages.googleSignInFailed);
    case "LINKEDIN_ERROR":
      return i18n._(betterAuthMessages.linkedInSignInFailed);
    case "APPLE_ERROR":
      return i18n._(betterAuthMessages.appleSignInFailed);
    case "MAGIC_LINK_ERROR":
      return i18n._(betterAuthMessages.emailOtpFailed);
    case "PASSWORD_ERROR":
      return i18n._(betterAuthMessages.invalidCredentials);
    case "SIGN_UP_ERROR":
      return i18n._(betterAuthMessages.generic);

    case "TOO_MANY_ATTEMPTS":
    case "TOO_MANY_REQUESTS":
      return i18n._(betterAuthMessages.tooManyAttempts);
    case "INVALID_CREDENTIALS":
    case "INVALID_EMAIL_OR_PASSWORD":
      return i18n._(betterAuthMessages.invalidCredentials);
    case "INVALID_PASSWORD":
      return i18n._(betterAuthMessages.invalidPassword);
    case "EMAIL_NOT_VERIFIED":
      return i18n._(betterAuthMessages.emailNotVerified);
    case "ACCOUNT_LOCKED":
      return i18n._(betterAuthMessages.accountLocked);
    case "ACCOUNT_TEMPORARILY_LOCKED":
      return i18n._(betterAuthMessages.accountTemporarilyLocked);
    case "INVALID_CODE":
      return i18n._(betterAuthMessages.invalidTwoFactorCode);
    case "INVALID_BACKUP_CODE":
      return i18n._(betterAuthMessages.invalidBackupCode);
    case "INVALID_TWO_FACTOR_COOKIE":
    case "TWO_FACTOR_NOT_ENABLED":
    case "TOTP_NOT_ENABLED":
    case "TOTP_CHALLENGE_EXPIRED":
      return i18n._(betterAuthMessages.twoFactorSessionExpired);
    case "TOTP_CODE_REUSED":
      return i18n._(betterAuthMessages.totpCodeReused);
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return i18n._(betterAuthMessages.userAlreadyExists);
    case "INVALID_EMAIL":
      return i18n._(betterAuthMessages.invalidEmail);
    case "PASSWORD_TOO_SHORT":
      return i18n._(betterAuthMessages.passwordTooShort);
    case "PASSWORD_TOO_LONG":
      return i18n._(betterAuthMessages.passwordTooLong);
    case "PASSWORD_TOO_WEAK":
      return i18n._(betterAuthMessages.passwordTooWeak);
    case "PASSWORD_REUSED":
      return i18n._(betterAuthMessages.passwordReused);
    case "EMAIL_PASSWORD_SIGN_UP_DISABLED":
    case "EMAIL_PASSWORD_DISABLED":
      return i18n._(betterAuthMessages.signUpDisabled);

    case "INVALID_OTP":
    case "OTP_EXPIRED":
      return i18n._(betterAuthMessages.invalidOtp);
    case "INVALID_TOKEN":
    case "TOKEN_EXPIRED":
    case "EXPIRED_TOKEN":
      return i18n._(betterAuthMessages.invalidToken);
    case "ATTEMPTS_EXCEEDED":
      return i18n._(betterAuthMessages.tooManyAttempts);
    case "SESSION_EXPIRED":
      return i18n._(betterAuthMessages.sessionExpired);
    case "SESSION_NOT_FRESH":
      return i18n._(betterAuthMessages.sessionNotFresh);
    case "LAST_PASSKEY":
      return i18n._(betterAuthMessages.lastPasskey);
    case "PASSKEY_USER_VERIFICATION_REQUIRED":
      return i18n._(betterAuthMessages.passkeyUserVerification);
    case "FAILED_TO_CREATE_SESSION":
    case "FAILED_TO_CREATE_USER":
      return i18n._(betterAuthMessages.generic);

    case "NEW_USER_SIGNUP_DISABLED":
      return i18n._(betterAuthMessages.signUpDisabled);

    case "ACCESS_DENIED":
      return i18n._(betterAuthMessages.oauthCancelled);
    case "PLEASE_RESTART_THE_PROCESS":
      return i18n._(betterAuthMessages.restartSignIn);
    case "STATE_MISMATCH":
    case "STATE_INVALID":
    case "STATE_SECURITY_MISMATCH":
    case "STATE_GENERATION_ERROR":
    case "STATE_NOT_FOUND":
      return i18n._(betterAuthMessages.oauthSessionExpired);
    case "INVALID_CALLBACK_REQUEST":
    case "NO_CODE":
    case "OAUTH_PROVIDER_NOT_FOUND":
    case "OAUTH_CODE_MISSING":
      return i18n._(betterAuthMessages.restartSignIn);
    case "UNABLE_TO_GET_USER_INFO":
    case "FAILED_TO_GET_USER_INFO":
      return i18n._(betterAuthMessages.providerEmailMissing);
    case "EMAIL_NOT_FOUND":
    case "USER_EMAIL_NOT_FOUND":
      return i18n._(betterAuthMessages.providerEmailMissing);
    case "NO_CALLBACK_URL":
    case "INVALID_CALLBACK_URL":
    case "INVALID_REDIRECT_URL":
    case "INVALID_ERROR_CALLBACK_URL":
    case "INVALID_NEW_USER_CALLBACK_URL":
      return i18n._(betterAuthMessages.restartSignIn);
    case "UNABLE_TO_LINK_ACCOUNT":
    case "ACCOUNT_NOT_LINKED":
    case "ACCOUNT_ALREADY_LINKED_TO_DIFFERENT_USER":
    case "EMAIL_DOESN'T_MATCH":
    case "EMAIL_DOESNT_MATCH":
      return i18n._(betterAuthMessages.oauthSessionExpired);
    case "SIGNUP_DISABLED":
      return i18n._(betterAuthMessages.signUpDisabled);
    case "UNABLE_TO_CREATE_USER":
    case "UNABLE_TO_CREATE_SESSION":
      return i18n._(betterAuthMessages.generic);

    case "AUTH_CANCELLED":
    case "ERROR_CEREMONY_ABORTED":
      return null;

    default:
      return null;
  }
}

export function getUrlAuthError(searchParams: URLSearchParams): string | null {
  const errors = searchParams.getAll("error");
  if (errors.length === 0) return null;
  return errors[errors.length - 1] ?? null;
}

export function authErrorMessage(error: unknown, i18n: I18n): string {
  if (!isBetterAuthError(error)) {
    return i18n._(betterAuthMessages.generic);
  }

  if (error.status === 429) {
    return i18n._(betterAuthMessages.tooManyAttempts);
  }

  if (error.code) {
    const mapped = authErrorCodeMessage(error.code, i18n);
    if (mapped) return mapped;
  }

  return i18n._(betterAuthMessages.generic);
}
