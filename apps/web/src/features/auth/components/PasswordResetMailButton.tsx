"use client";

import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Mail } from "@hvelv/ui/components/icons";

type ResetMailButtonProps = {
  canSend: boolean;
  cooldownLabel: string;
  hasCredential: boolean;
  isResend: boolean;
  disabled: boolean;
  loading: boolean;
  onClick: () => void;
};

function ResetMailButtonLabel({
  canSend,
  cooldownLabel,
  hasCredential,
  isResend,
}: Pick<
  ResetMailButtonProps,
  "canSend" | "cooldownLabel" | "hasCredential" | "isResend"
>) {
  const { t } = useLingui();

  if (!canSend) {
    return isResend
      ? t`Resend in ${cooldownLabel}`
      : t`Available in ${cooldownLabel}`;
  }

  if (isResend) {
    return t`Resend password update link`;
  }

  return hasCredential
    ? t`Email me a password update link`
    : t`Email me a link to set a password`;
}

export function PasswordResetMailButton({
  canSend,
  cooldownLabel,
  hasCredential,
  isResend,
  disabled,
  loading,
  onClick,
}: ResetMailButtonProps) {
  return (
    <Button
      type="button"
      className="w-full"
      disabled={disabled}
      loading={loading}
      onClick={onClick}
      text={
        <ResetMailButtonLabel
          canSend={canSend}
          cooldownLabel={cooldownLabel}
          hasCredential={hasCredential}
          isResend={isResend}
        />
      }
      icon={<Mail className="h-4 w-4" aria-hidden />}
    />
  );
}
