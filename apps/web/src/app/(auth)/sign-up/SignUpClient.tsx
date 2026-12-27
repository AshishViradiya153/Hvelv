"use client";

import { useSearchParams } from "next/navigation";
import { useLingui } from "@lingui/react/macro";

import { AuthForm, safeReturnToParam, useAuthFlow } from "@/features/auth";
import { useInviteContext } from "@/features/sharing";

export function SignUpClient() {
  const { t } = useLingui();
  const searchParams = useSearchParams();
  const returnTo = safeReturnToParam(searchParams.get("returnTo")) ?? "";
  const { invitationContext, invitedEmail } = useInviteContext(returnTo);

  const {
    showEmailForm,
    emailAuthMethod,
    setEmailAuthMethod,
    loading,
    otpSent,
    sentEmail,
    otpValue,
    resendCooldown,
    checkEmailVariant,
    error,
    alternateAuthHref,
    handleGoogleSignIn,
    handleLinkedInSignIn,
    handleAppleSignIn,
    handleSendOtp,
    handleOtpChange,
    handleVerifyOtp,
    handleResendOtp,
    handleEmailPassword,
    handleResendEmail,
    handleEmailContinue,
    handleBackToLogIn,
    handleRewriteEmail,
  } = useAuthFlow("sign-up");

  return (
    <AuthForm
      mode="sign-up"
      title={
        showEmailForm
          ? emailAuthMethod === "password"
            ? t`Sign up with email`
            : otpSent
              ? t`Enter your code`
              : t`What's your email address?`
          : t`Sign up for Hvelv`
      }
      showEmailForm={showEmailForm}
      emailAuthMethod={emailAuthMethod}
      onEmailAuthMethodChange={setEmailAuthMethod}
      loading={loading}
      otpSent={otpSent}
      sentEmail={sentEmail}
      otpValue={otpValue}
      resendCooldown={resendCooldown}
      checkEmailVariant={checkEmailVariant}
      error={error}
      invitationContext={invitationContext}
      defaultEmail={invitedEmail ?? undefined}
      alternateAuthHref={alternateAuthHref}
      onGoogleSignIn={handleGoogleSignIn}
      onLinkedInSignIn={handleLinkedInSignIn}
      onAppleSignIn={handleAppleSignIn}
      onEmailContinue={handleEmailContinue}
      onBackToLogIn={handleBackToLogIn}
      onRewriteEmail={handleRewriteEmail}
      onOtpEmailSubmit={handleSendOtp}
      onOtpChange={handleOtpChange}
      onOtpVerify={handleVerifyOtp}
      onResendOtp={handleResendOtp}
      onEmailPasswordSubmit={handleEmailPassword}
      onResendVerificationEmail={handleResendEmail}
    />
  );
}
