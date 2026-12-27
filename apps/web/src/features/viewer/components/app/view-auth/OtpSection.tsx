"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { DotIcon } from "@hvelv/ui/components/icons";
import { OtpInput } from "@hvelv/ui/components/otpInput";

import { obfuscateEmail } from "@/features/auth";

const OTP_ACTION_LINK_CLASS =
  "text-muted-foreground hover:text-foreground cursor-pointer underline-offset-3 transition-colors enabled:hover:underline enabled:hover:decoration-dotted disabled:cursor-not-allowed disabled:opacity-50";

interface OtpSectionProps {
  otpCode: string;
  onOtpChange: (value: string) => void;
  onReset: () => void;
  onResend: () => void;
  isLoading: boolean;
  isResending: boolean;
  resendCooldown: number;
  enablePassword: boolean;
  email: string;
}

export function OtpSection({
  otpCode,
  onOtpChange,
  onReset,
  onResend,
  isLoading,
  isResending,
  resendCooldown,
  enablePassword,
  email,
}: OtpSectionProps) {
  const { t } = useLingui();
  const obfuscatedEmail = obfuscateEmail(email.trim());
  const cooldownLabel = `0:${String(resendCooldown).padStart(2, "0")}`;
  const resendLabel =
    resendCooldown > 0 ? t`Resend code in ${cooldownLabel}` : t`Resend code`;
  const actionsBusy = isLoading || isResending;

  return (
    <div className="space-y-4">
      <p className="text-center text-sm">
        <Trans>
          We&apos;ve sent a verification code to{" "}
          <span className="font-medium">{obfuscatedEmail}</span>
        </Trans>
      </p>
      <div className="flex justify-center">
        <OtpInput
          value={otpCode}
          onChange={onOtpChange}
          disabled={isLoading}
          autoFocus
        />
      </div>
      <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-4 text-xs">
        <button
          type="button"
          onClick={onReset}
          disabled={actionsBusy}
          className={`${OTP_ACTION_LINK_CLASS} justify-self-end`}
        >
          {enablePassword ? (
            <Trans>Change password</Trans>
          ) : (
            <Trans>Change email</Trans>
          )}
        </button>

        <div role="separator" className="text-muted-foreground opacity-60">
          <DotIcon className="h-4 w-4" />
        </div>

        <button
          type="button"
          onClick={onResend}
          disabled={actionsBusy || resendCooldown > 0}
          className={`${OTP_ACTION_LINK_CLASS} justify-self-start`}
        >
          {isResending ? <Trans>Sending…</Trans> : resendLabel}
        </button>
      </div>
    </div>
  );
}
