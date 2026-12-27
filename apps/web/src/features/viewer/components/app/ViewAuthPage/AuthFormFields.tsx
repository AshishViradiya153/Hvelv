"use client";

import * as React from "react";
import Link from "next/link";
import { Trans } from "@lingui/react/macro";

import { PUBLIC_PRIVACY_URL } from "@hvelv/shared/lib/brand";

import { AgreementSection } from "../view-auth/AgreementSection";
import { EmailInput } from "../view-auth/EmailInput";
import { FirstNameInput } from "../view-auth/FirstNameInput";
import { PasswordInput } from "../view-auth/PasswordInput";

function LegalText() {
  return (
    <div className="text-center text-xs text-inherit opacity-80">
      <Trans>
        Your information will be shared with the link owner.{" "}
        <Link
          href={PUBLIC_PRIVACY_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="text-inherit hover:underline"
        >
          Privacy Policy
        </Link>
      </Trans>
    </div>
  );
}

export function AuthFormFields({
  flags,
  agreementDocument,
  agreementDocumentName,
  firstName,
  email,
  password,
  trimmedEmail,
  emailError,
  validateEmailInput,
  onFirstNameChange,
  onEmailChange,
  onPasswordChange,
  onAgreementChange,
  onOpenSidebar,
}: {
  flags: {
    needsAgreement: boolean;
    emailRequired: boolean;
    enablePassword: boolean;
    hasValidSession: boolean;
    inviteEmailLocked: boolean;
    inviteNameLocked: boolean;
    isLoading: boolean;
    isAgreementAccepted: boolean;
    isAgreementPending: boolean;
    needsReaccept: boolean;
  };
  agreementDocument: { name: string } | null;
  agreementDocumentName: string;
  firstName: string;
  email: string;
  password: string;
  trimmedEmail: string;
  emailError: string | null;
  validateEmailInput: (email: string) => boolean;
  onFirstNameChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onEmailChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onPasswordChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onAgreementChange: (checked: boolean) => void;
  onOpenSidebar: () => void | Promise<void>;
}) {
  return (
    <div className="space-y-2">
      {flags.needsAgreement && (
        <FirstNameInput
          id="firstName"
          value={firstName}
          onChange={onFirstNameChange}
          disabled={flags.inviteNameLocked}
          isLoading={flags.isLoading}
        />
      )}
      {(flags.needsAgreement || flags.emailRequired) && (
        <EmailInput
          id="email"
          value={email}
          onChange={onEmailChange}
          onBlur={() => {
            if (trimmedEmail) {
              validateEmailInput(trimmedEmail);
            }
          }}
          disabled={flags.hasValidSession || flags.inviteEmailLocked}
          error={emailError}
          isLoading={flags.isLoading}
        />
      )}
      {flags.enablePassword && (
        <PasswordInput
          id="password"
          value={password}
          onChange={onPasswordChange}
          disabled={flags.hasValidSession}
          isLoading={flags.isLoading}
          hasValidSession={flags.hasValidSession}
        />
      )}
      {flags.needsAgreement && agreementDocument && (
        <AgreementSection
          agreementDocumentName={agreementDocumentName}
          isAgreementAccepted={flags.isAgreementAccepted}
          isAgreementPending={flags.isAgreementPending}
          needsReaccept={flags.needsReaccept}
          onAgreementChange={onAgreementChange}
          onOpenSidebar={onOpenSidebar}
        />
      )}
      <LegalText />
    </div>
  );
}
