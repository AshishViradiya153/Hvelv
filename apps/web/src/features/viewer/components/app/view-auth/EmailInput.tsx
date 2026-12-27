"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Input } from "@hvelv/ui/components/input";
import { Label } from "@hvelv/ui/components/label";

interface EmailInputProps {
  id: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onBlur: () => void;
  disabled?: boolean | undefined;
  error?: string | null | undefined;
  isLoading?: boolean | undefined;
  required?: boolean | undefined;
}

export function EmailInput({
  id,
  value,
  onChange,
  onBlur,
  disabled = false,
  error,
  isLoading = false,
  required = true,
}: EmailInputProps) {
  const { t } = useLingui();

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>
        <Trans>Email</Trans>
      </Label>
      <Input
        id={id}
        type="email"
        placeholder={t`Enter your email address`}
        disabled={isLoading || disabled}
        autoComplete="email"
        className={`h-12 w-full ${
          error ? "border-destructive focus:border-destructive" : ""
        }`}
        autoFocus={true}
        value={value}
        onChange={onChange}
        onBlur={onBlur}
        aria-invalid={!!error}
        aria-describedby={error ? "email-error" : undefined}
        required={required}
      />
      {error && (
        <div
          id="email-error"
          className="text-destructive flex items-center text-sm"
          role="alert"
        >
          {error}
        </div>
      )}
    </div>
  );
}
