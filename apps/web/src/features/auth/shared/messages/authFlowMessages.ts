import { msg } from "@lingui/core/macro";

export const EMAIL_OTP_LENGTH = 6;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;

export const authFlowMessages = {
  logInFailedGeneric: msg`Log in failed. Please try again.`,
  signUpFailedGeneric: msg`Sign up failed. Please try again.`,
  passkeysNeedHttps: msg`Passkeys need HTTPS (or localhost).`,
  otpSent: msg`Code sent! Check your email.`,
  otpVerified: msg`Verified! Signing you in…`,
  otpResent: msg`New code sent. Check your email.`,
  verifyEmailBeforeSignIn: msg`Verify your email before signing in. We sent you a new link.`,
  verificationEmailSent: msg`Verification email sent. Check your inbox.`,
  redirectingToGoogle: msg`Redirecting to Google…`,
  redirectingToLinkedIn: msg`Redirecting to LinkedIn…`,
  redirectingToApple: msg`Redirecting to Apple…`,
} as const;
