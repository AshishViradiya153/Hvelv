import "server-only";

import type { I18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { APIError } from "better-auth/api";

import { authMsgs as authEmailMsg } from "@hvelv/emails/lib/authMessages";
import { viewerMsgs } from "@hvelv/emails/lib/emailMessages";
import { EmailOtpCode } from "@hvelv/emails/primitives";
import {
  AuthEmailFootnote,
  AuthEmailHeading,
  AuthEmailLayout,
  AuthEmailParagraph,
} from "@hvelv/emails/templates/authEmailLayout";
import OtpVerification from "@hvelv/emails/templates/otpVerification";
import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { sendAuthEmail } from "@/lib/emails/authEmail";
import { emailI18nFor } from "@/lib/emails/i18n";
import { emailKey, hashEmailAnchor } from "@/lib/emails/keys";
import { isEmailDryRun, isEmailEnabled } from "@/lib/emails/sender";

function AuthEmailOtp({
  i18n,
  username,
  code,
}: {
  i18n: I18n;
  username: string;
  code: string;
}) {
  const t = msgTr(i18n);
  return (
    <AuthEmailLayout preview={t(authEmailMsg.otpPreview)} i18n={i18n}>
      <AuthEmailHeading>{t(authEmailMsg.otpHeadline)}</AuthEmailHeading>
      <AuthEmailParagraph>
        {t(authEmailMsg.otpBody, { username })}
      </AuthEmailParagraph>
      <EmailOtpCode code={code} />
      <AuthEmailFootnote>{t(authEmailMsg.otpFootnote)}</AuthEmailFootnote>
    </AuthEmailLayout>
  );
}

/** Single-use, attempt-limited OTP; never a prefetchable URL. */
export async function sendAuthEmailOtp(
  email: string,
  otp: string,
): Promise<void> {
  if (isEmailDryRun()) {
    console.warn("🚀 DEV MODE - Email OTP (copy this to test):");
    console.warn("🔑", otp);
    return;
  }
  if (isEmailEnabled()) {
    try {
      const i18n = await emailI18nFor({ email });
      await sendAuthEmail({
        fromLocalPart: "noreply",
        to: email,
        subject: i18n._(authEmailMsg.subjectOtp),
        react: AuthEmailOtp({
          i18n,
          username: email.split("@")[0] ?? email,
          code: otp,
        }),
        idempotencyKey: emailKey(
          "auth-otp",
          hashEmailAnchor(`${email}:${otp}`),
        ),
        // Request-path send: fail fast instead of blocking the OTP request.
        maxAttempts: 2,
        timeoutMs: 10_000,
      });
      // Never log the OTP or recipient - both are credential material.
      console.warn("✅ Email OTP sent successfully");
    } catch (error) {
      console.error("❌ Failed to send email OTP:", error);
      throw new APIError("INTERNAL_SERVER_ERROR", {
        message: msgTr(await emailI18nFor({ email }))(
          msg`Failed to send verification code`,
        ),
      });
    }
  } else if (
    process.env.NODE_ENV === "development" &&
    process.env["EMAIL_DEBUG_OTP"] === "true"
  ) {
    // Dev-only explicit opt-in: an OTP is a live credential, never log it in prod.
    console.warn("🚀 DEVELOPMENT MODE - Email OTP (copy this to test):");
    console.warn("🔑", otp);
  }
}

export async function sendOtpEmail(email: string, code: string): Promise<void> {
  if (isEmailDryRun()) {
    console.warn("🚀 DEV MODE - Viewer OTP (copy this to test):");
    console.warn("🔑", code);
    return;
  }
  if (isEmailEnabled()) {
    try {
      const i18n = await emailI18nFor({ email });
      await sendAuthEmail({
        fromLocalPart: "noreply",
        to: email,
        subject: i18n._(viewerMsgs.subjectOtp),
        react: OtpVerification({ i18n, code }),
        idempotencyKey: emailKey(
          "viewer-otp",
          hashEmailAnchor(`${email}:${code}`),
        ),
        maxAttempts: 2,
        timeoutMs: 10_000,
      });
      console.warn("✅ OTP verification email sent successfully");
    } catch (error) {
      console.error("❌ Failed to send OTP verification email:", error);
      throw error;
    }
  } else if (
    process.env.NODE_ENV === "development" &&
    process.env["EMAIL_DEBUG_OTP"] === "true"
  ) {
    console.warn("🚀 DEVELOPMENT MODE - OTP Code (copy this to test):");
    console.warn("🔑", code);
  }
}
