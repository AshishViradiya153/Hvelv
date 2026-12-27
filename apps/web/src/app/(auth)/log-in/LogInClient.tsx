"use client";

import { useSearchParams } from "next/navigation";
import { useLingui } from "@lingui/react/macro";

import { AuthForm, safeReturnToParam, useAuthFlow } from "@/features/auth";
import { useInviteContext } from "@/features/sharing";

export function LogInClient() {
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
    forgotPasswordHref,
    handleGoogleSignIn,
    handleLinkedInSignIn,
    handleAppleSignIn,
    handlePasskeySignIn,
    primePasskeyAutofill,
    handleSendOtp,
    handleOtpChange,
    handleVerifyOtp,
    handleResendOtp,
    handleEmailPassword,
    handleResendEmail,
    handleEmailContinue,
    handleBackToLogIn,
    handleRewriteEmail,
  } = useAuthFlow("log-in");

  return (
    <AuthForm
      mode="log-in"
      title={
        showEmailForm
          ? emailAuthMethod === "password"
            ? t`Log in with email`
            : otpSent
              ? t`Enter your code`
              : t`What's your email address?`
          : t`Log in to Hvelv`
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
      forgotPasswordHref={forgotPasswordHref}
      onGoogleSignIn={handleGoogleSignIn}
      onLinkedInSignIn={handleLinkedInSignIn}
      onAppleSignIn={handleAppleSignIn}
      onPasskeySignIn={handlePasskeySignIn}
      onPasskeyEmailFieldFocus={primePasskeyAutofill}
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
