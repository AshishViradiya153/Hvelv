"use client";

import { useMemo } from "react";

import type { LinkContext } from "@/lib/actions/linkData";

type Link = LinkContext["link"];

export function useViewAuthPageSubmit({
  link,
  emailRequired,
  needsAgreement,
  hasValidSession,
  isLoading,
  showOtpInput,
  isAgreementAccepted,
  emailError,
  password,
  trimmedEmail,
  otpCode,
}: {
  link: Link;
  emailRequired: boolean;
  needsAgreement: boolean;
  hasValidSession: boolean;
  isLoading: boolean;
  showOtpInput: boolean;
  isAgreementAccepted: boolean;
  emailError: string | null;
  password: string;
  trimmedEmail: string;
  otpCode: string;
}) {
  const isEmailValid = !emailRequired || Boolean(trimmedEmail && !emailError);

  const isPasswordValid = !link?.enablePassword || Boolean(password.trim());

  const isOtpValid = otpCode.length === 6;

  const isSubmitBusy = isLoading || hasValidSession;

  const isSubmitDisabled = useMemo(() => {
    let disabled = isSubmitBusy || (needsAgreement && !isAgreementAccepted);
    if (showOtpInput) {
      disabled = disabled || (!hasValidSession && !isOtpValid);
    } else {
      if (!hasValidSession) {
        if (link?.enablePassword && link.emailAuthenticated) {
          disabled = disabled || !isEmailValid || !password.trim();
        } else {
          disabled = disabled || !isEmailValid || !isPasswordValid;
        }
      }
    }
    return disabled;
  }, [
    isSubmitBusy,
    showOtpInput,
    hasValidSession,
    isOtpValid,
    link?.enablePassword,
    link?.emailAuthenticated,
    isEmailValid,
    isPasswordValid,
    password,
    needsAgreement,
    isAgreementAccepted,
  ]);

  return { isSubmitBusy, isSubmitDisabled };
}
