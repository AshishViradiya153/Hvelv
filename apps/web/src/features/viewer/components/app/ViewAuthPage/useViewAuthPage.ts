"use client";

import * as React from "react";
import { useMemo, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import {
  AGREEMENT_FILE_EXTENSIONS,
  useAgreementAccessToken,
} from "@/features/agreements";
import {
  useEmailStorage,
  useEmailValidation,
  useViewAuthConfig,
} from "@/features/viewer/components/app/shared/viewAuthHooks";
import type { ViewAuthPageProps } from "@/features/viewer/components/app/shared/viewAuthTypes";
import { isDataroomLink as checkIsDataroomLink } from "@/features/viewer/components/app/shared/viewAuthUtils";
import { safeInviteTokenFrom } from "@/features/viewer/components/app/shared/viewTypes";

import { useViewerBrandKit } from "../branding";
import { useFormSubmission } from "../view-auth/hooks/useFormSubmission";
import { useResendOtp } from "../view-auth/hooks/useResendOtp";
import { useRoomApi } from "../view-auth/hooks/useRoomApi";
import { useViewAuthPageAgreement } from "./useViewAuthPageAgreement";
import { useViewAuthPageForm } from "./useViewAuthPageForm";
import { useViewAuthPageSubmit } from "./useViewAuthPageSubmit";

function cleanAgreementName(name: string): string {
  for (const ext of AGREEMENT_FILE_EXTENSIONS) {
    const suffix = `.${ext}`;
    if (name.toLowerCase().endsWith(suffix)) {
      return name.slice(0, -suffix.length);
    }
  }
  return name;
}

export function useViewAuthPage({
  link,
  searchParams,
  onViewDataReady,
  userId,
  userEmail,
  documentId,
  dataRoomId,
  dataroomSession,
  collectSession,
  inviteEmailLocked = false,
  inviteNameLocked = false,
}: ViewAuthPageProps) {
  const { t } = useLingui();

  const previewToken = useMemo(() => {
    const token = searchParams["previewToken"];
    return typeof token === "string" ? token : undefined;
  }, [searchParams]);

  const inviteToken = useMemo(
    () => safeInviteTokenFrom(searchParams),
    [searchParams],
  );

  const { email: storedEmail, remember: setStoredEmail } = useEmailStorage(
    link?.id,
  );

  const emailParam = searchParams["email"];
  const searchParamsEmail = useMemo(() => {
    return typeof emailParam === "string" ? emailParam.trim() : "";
  }, [emailParam]);

  const firstNameParam = searchParams["firstName"];
  const searchParamsFirstName = useMemo(() => {
    return typeof firstNameParam === "string" ? firstNameParam.trim() : "";
  }, [firstNameParam]);

  const {
    emailRequired,
    needsAgreement,
    hasValidSession,
    initialEmail,
    agreementDocument,
  } = useViewAuthConfig(
    link,
    dataroomSession,
    searchParamsEmail,
    storedEmail,
    collectSession,
    userEmail,
  );

  const {
    values,
    trimmedEmail,
    isLoading,
    setIsLoading,
    error,
    setError,
    emailError,
    setEmailError,
    showOtpInput,
    setShowOtpInput,
    otpCode,
    setOtpCode,
    resendCooldown,
    setResendCooldown,
    handleSessionEmail,
    handleEmailChange,
    handleFirstNameChange,
    handlePasswordChange,
    handleOtpChange,
    handleResetOtp,
  } = useViewAuthPageForm(initialEmail, searchParamsFirstName || null);

  const agreementAccess = useAgreementAccessToken({
    linkId: link?.id ?? null,
    enabled: Boolean(needsAgreement && agreementDocument),
    previewToken,
    password: values.password || null,
    email: trimmedEmail,
  });

  const {
    isAgreementAccepted,
    isAgreementPending,
    needsReaccept,
    isSidebarOpen,
    setIsSidebarOpen,
    handleAgreementChange,
    handleAgreementInvalidated,
    handleOpenSidebar,
  } = useViewAuthPageAgreement({
    link,
    firstName: values.firstName,
    trimmedEmail,
    onTokenStale: agreementAccess.remint,
  });

  const [isResending, setIsResending] = useState(false);

  const brandKit = useViewerBrandKit();
  const title =
    brandKit?.authTitle?.trim() || t`Required your action to continue`;

  const linkStatus = React.useMemo(() => {
    if (!link) return null;
    if (!link.isActive) return "inactive" as const;
    if (link.isArchived) return "archived" as const;
    if (link.expiresAt && new Date(link.expiresAt) < new Date()) {
      return {
        type: "expired" as const,
        message: t`This link has expired and is no longer available.`,
        title: t`Link Expired`,
      };
    }
    return null;
  }, [link, t]);

  const validateEmailInput = useEmailValidation(emailRequired, setEmailError);

  const isDataroomLink = useMemo(
    () =>
      link
        ? checkIsDataroomLink(link.linkType, link.dataRoomId, documentId)
        : false,
    [link, documentId],
  );

  const callDataroomApi = useRoomApi(link, previewToken, userId, inviteToken);

  const resend = useResendOtp({
    link,
    values,
    userId,
    inviteToken,
    requiresAgreement: needsAgreement,
    isDataroomLink,
    callDataroomApi,
    handleSessionEmail,
    setIsResending,
    setError,
    isResending,
    resendCooldown,
    setOtpCode,
    setResendCooldown,
  });

  const handleSubmit = useFormSubmission({
    link,
    values,
    trimmedEmail,
    otpCode,
    showOtpInput,
    isEmailRequired: emailRequired,
    requiresAgreement: needsAgreement,
    isAgreementAccepted,
    isDataroomLink,
    hasValidSession,
    documentId,
    dataRoomId,
    previewToken,
    userId,
    inviteToken,
    isLoading,
    validateEmailInput,
    setIsLoading,
    setError,
    setShowOtpInput,
    setOtpCode,
    setResendCooldown,
    setStoredEmail,
    handleSessionEmail,
    onViewDataReady,
    callDataroomApi,
    onAgreementInvalidated: handleAgreementInvalidated,
  });

  const { isSubmitBusy, isSubmitDisabled } = useViewAuthPageSubmit({
    link,
    emailRequired,
    needsAgreement,
    hasValidSession,
    isLoading,
    showOtpInput,
    isAgreementAccepted,
    emailError,
    password: values.password,
    trimmedEmail,
    otpCode,
  });

  const agreementDocumentName =
    needsAgreement && agreementDocument
      ? cleanAgreementName(agreementDocument.name)
      : "";

  return {
    link,
    title,
    linkStatus,
    agreementDocumentName,
    error,
    hasValidSession,
    showOtpInput,
    isLoading,
    isResending,
    resendCooldown,
    otpCode,
    handleOtpChange,
    handleResetOtp,
    resend,
    handleSubmit,
    handleFirstNameChange,
    handleEmailChange,
    handlePasswordChange,
    handleAgreementChange,
    handleOpenSidebar,
    validateEmailInput,
    values,
    trimmedEmail,
    emailError,
    emailRequired,
    needsAgreement,
    previewToken,
    inviteEmailLocked,
    inviteNameLocked,
    agreementDocument,
    isAgreementAccepted,
    isAgreementPending,
    needsReaccept,
    isSidebarOpen,
    setIsSidebarOpen,
    isSubmitBusy,
    isSubmitDisabled,
    isDataroomLink,
    agreementAccess,
  };
}
