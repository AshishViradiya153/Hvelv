"use client";

import { Trans } from "@lingui/react/macro";

import { PUBLIC_APP_URL } from "@hvelv/shared/lib/brand";
import { cn } from "@hvelv/ui/lib/utils";

import { UnderConstructionView } from "@/components/common/UnderConstructionView";
import { formatOrgDisplayName } from "@/features/organization";
import { ViewerUnavailable } from "@/features/viewer/components/app/chrome/shell/boot/ViewerUnavailable";
import { ViewerLocaleSwitcher } from "@/features/viewer/components/app/chrome/shell/header/ViewerLocaleSwitcher";
import type { ViewAuthPageProps } from "@/features/viewer/components/app/shared/viewAuthTypes";

import { OtpSection } from "../view-auth/OtpSection";
import { PoweredByBadge } from "../view-auth/PoweredByBadge";
import { AgreementPagesSidebar } from "./AgreementPagesSidebar";
import { AuthFormFields } from "./AuthFormFields";
import { AuthenticatedNotice, AuthStatusSection } from "./AuthStatusSection";
import { AuthSubmitButton } from "./AuthSubmitButton";
import { useViewAuthPage } from "./useViewAuthPage";

function RequesterEyebrow({
  organizationName,
  className,
}: {
  organizationName?: string | null | undefined;
  className?: string | undefined;
}) {
  const name = formatOrgDisplayName(organizationName);
  if (!name) return null;
  return (
    <p className={cn("text-muted-foreground text-xs font-medium", className)}>
      <Trans>{name} is requesting documents</Trans>
    </p>
  );
}

export function ViewAuthPage(props: ViewAuthPageProps) {
  const {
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
    needsAgreement,
    emailRequired,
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
  } = useViewAuthPage(props);

  if (!link) {
    return null;
  }

  if (linkStatus === "inactive" || linkStatus === "archived") {
    return <ViewerUnavailable reason={linkStatus} />;
  }

  if (linkStatus) {
    return (
      <UnderConstructionView
        title={linkStatus.title}
        message={linkStatus.message}
        buttonHref={PUBLIC_APP_URL}
      />
    );
  }

  return (
    <div className="bg-background relative flex min-h-svh items-center justify-center p-4 pb-20 sm:pb-4">
      <ViewerLocaleSwitcher className="absolute" />
      <div className="w-full max-w-sm space-y-6">
        <div className="space-y-4">
          <RequesterEyebrow
            organizationName={props.organizationName}
            className="text-center"
          />
          <h1 className={cn("text-xl", "text-center")}>{title}</h1>
          <AuthStatusSection hasValidSession={hasValidSession} error={error} />
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {hasValidSession ? (
              <AuthenticatedNotice />
            ) : showOtpInput ? (
              <OtpSection
                otpCode={otpCode}
                onOtpChange={handleOtpChange}
                onReset={handleResetOtp}
                onResend={resend}
                isLoading={isLoading}
                isResending={isResending}
                resendCooldown={resendCooldown}
                enablePassword={link.enablePassword}
                email={trimmedEmail}
              />
            ) : (
              <AuthFormFields
                flags={{
                  needsAgreement,
                  emailRequired,
                  enablePassword: link.enablePassword,
                  hasValidSession,
                  inviteEmailLocked,
                  inviteNameLocked,
                  isLoading,
                  isAgreementAccepted,
                  isAgreementPending,
                  needsReaccept,
                }}
                agreementDocument={agreementDocument}
                agreementDocumentName={agreementDocumentName}
                firstName={values.firstName}
                email={values.email}
                password={values.password}
                trimmedEmail={trimmedEmail}
                emailError={emailError}
                validateEmailInput={validateEmailInput}
                onFirstNameChange={handleFirstNameChange}
                onEmailChange={handleEmailChange}
                onPasswordChange={handlePasswordChange}
                onAgreementChange={handleAgreementChange}
                onOpenSidebar={handleOpenSidebar}
              />
            )}

            <AuthSubmitButton
              disabled={isSubmitDisabled}
              loading={isSubmitBusy}
              flags={{
                hasValidSession,
                showOtpInput,
                needsAgreement,
                isDataroomLink,
              }}
              linkType={link.linkType}
            />
          </form>
        </div>
      </div>
      <PoweredByBadge />
      {needsAgreement && agreementDocument && (
        <AgreementPagesSidebar
          isOpen={isSidebarOpen}
          onOpenChange={setIsSidebarOpen}
          linkId={link.id}
          documentName={agreementDocumentName}
          assetToken={agreementAccess.assetToken}
          previewToken={agreementAccess.previewToken}
          accessReady={agreementAccess.ready}
          accessError={agreementAccess.error}
          isAccessLoading={agreementAccess.isLoading}
          isWaitingForAccess={agreementAccess.isWaitingForAccess}
          onRetryAccess={agreementAccess.retry}
        />
      )}
    </div>
  );
}
