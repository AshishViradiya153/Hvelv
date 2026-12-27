"use client";

import { useCallback, useMemo, useRef } from "react";
import { useLingui } from "@lingui/react/macro";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { OTP_RESEND_COOLDOWN_SECONDS } from "@/features/auth";
import type { DataroomView } from "@/features/datarooms/server";
import type { ViewAuthValues } from "@/features/viewer/components/app/shared/viewAuthTypes";
import {
  callViewApi,
  isViewErr,
  isViewOk,
} from "@/features/viewer/shared/utils/tracking/viewApi.ts";
import type { LinkContext } from "@/lib/actions/linkData";

import type { CallDataroomApiOptions } from "./useRoomApi";

interface ResendOtpOptions {
  link: LinkContext["link"];
  values: ViewAuthValues;
  userId?: string | null | undefined;
  inviteToken?: string | undefined;
  requiresAgreement: boolean;
  isDataroomLink: boolean;
  callDataroomApi: (params: CallDataroomApiOptions) => Promise<DataroomView>;
  handleSessionEmail: (
    data: { sessionId?: string | undefined; viewerEmail?: string | undefined },
    fallbackEmail?: string,
  ) => void;
  setIsResending: (resending: boolean) => void;
  setError: (error: string | null) => void;
  isResending: boolean;
  resendCooldown: number;
  setOtpCode: (code: string) => void;
  setResendCooldown: (seconds: number) => void;
}

type ResendSessionData = {
  sessionId?: string | undefined;
  viewerEmail?: string | undefined;
};

/** One outcome application for both resend transports: bind the session
 * email, then success (clear + cooldown) or the carried/fallback error. */
function applyResendOutcome(args: {
  data: ResendSessionData;
  success: boolean;
  message?: string | undefined;
  emailToUse: string;
  handleSessionEmail: (data: ResendSessionData, fallbackEmail?: string) => void;
  setError: (error: string | null) => void;
  setIsResending: (resending: boolean) => void;
  failedResendMessage: string;
  onResendSuccess: () => void;
}): void {
  args.handleSessionEmail(args.data, args.emailToUse);
  if (args.success) {
    args.setError(null);
    args.onResendSuccess();
  } else {
    args.setError(args.message || args.failedResendMessage);
  }
  args.setIsResending(false);
}

export function useResendOtp({
  link,
  values,
  userId,
  inviteToken,
  requiresAgreement,
  isDataroomLink,
  callDataroomApi,
  handleSessionEmail,
  setIsResending,
  setError,
  isResending,
  resendCooldown,
  setOtpCode,
  setResendCooldown,
}: ResendOtpOptions) {
  const { t, i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const failedResendMessage = t`Failed to resend verification code.`;
  const linkNotFoundMessage = t`Link not found`;
  const networkErrorMessage = t`Network error. Please check your connection and try again.`;

  const emailToUse = values.email.trim();

  const nameValue = useMemo(
    () => (requiresAgreement ? values.firstName.trim() : undefined),
    [requiresAgreement, values.firstName],
  );

  const agreementParams = useMemo(
    () => ({
      name: nameValue,
    }),
    [nameValue],
  );

  const onResendSuccess = useCallback(() => {
    setOtpCode("");
    setResendCooldown(OTP_RESEND_COOLDOWN_SECONDS);
  }, [setOtpCode, setResendCooldown]);

  const linkId = link?.id;

  const handleDataroomResend = useCallback(async () => {
    const data = await callDataroomApi({
      email: emailToUse,
      ...(values.password.trim() ? { password: values.password } : {}),
      ...agreementParams,
    });
    applyResendOutcome({
      data,
      success: data.type === "email-verification",
      message: data.message,
      emailToUse,
      handleSessionEmail,
      setError,
      setIsResending,
      failedResendMessage,
      onResendSuccess,
    });
  }, [
    callDataroomApi,
    values.password,
    emailToUse,
    agreementParams,
    handleSessionEmail,
    setError,
    setIsResending,
    failedResendMessage,
    onResendSuccess,
  ]);

  const handleViewApiResend = useCallback(async () => {
    if (!linkId) {
      setError(linkNotFoundMessage);
      setIsResending(false);
      return;
    }

    const data = await callViewApi(
      {
        linkId,
        email: emailToUse,
        firstName: nameValue,
        password: values.password.trim() ? values.password : undefined,
        userId,
        invite: inviteToken,
      },
      tr,
    );
    applyResendOutcome({
      data,
      success: isViewOk(data) && data.type === "email-verification",
      message: isViewErr(data) ? data.message : undefined,
      emailToUse,
      handleSessionEmail,
      setError,
      setIsResending,
      failedResendMessage,
      onResendSuccess,
    });
  }, [
    linkId,
    values.password,
    emailToUse,
    nameValue,
    userId,
    inviteToken,
    handleSessionEmail,
    setError,
    setIsResending,
    failedResendMessage,
    linkNotFoundMessage,
    onResendSuccess,
    tr,
  ]);

  // Ref guard: state-only checks let a double-click slip two requests in
  // before the first setIsResending render commits.
  const resendingRef = useRef(false);

  const resend = useCallback(async () => {
    if (!link) {
      setError(linkNotFoundMessage);
      return;
    }

    if (resendingRef.current || isResending || resendCooldown > 0) return;
    resendingRef.current = true;

    setIsResending(true);
    setError(null);

    try {
      if (isDataroomLink) {
        await handleDataroomResend();
      } else {
        await handleViewApiResend();
      }
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : networkErrorMessage;
      setError(errorMessage);
      setIsResending(false);
    } finally {
      resendingRef.current = false;
    }
  }, [
    link,
    isResending,
    resendCooldown,
    isDataroomLink,
    setIsResending,
    setError,
    handleDataroomResend,
    handleViewApiResend,
    linkNotFoundMessage,
    networkErrorMessage,
  ]);

  return resend;
}
