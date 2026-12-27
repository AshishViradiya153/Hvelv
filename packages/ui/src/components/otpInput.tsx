"use client";

import { useId } from "react";

import { DotIcon } from "@hvelv/ui/components/icons";

import { InputOTP, InputOTPGroup, InputOTPSlot } from "./inputOtp";
import { Label } from "./label";

interface OtpInputProps {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly disabled?: boolean | undefined;
  readonly autoFocus?: boolean | undefined;
  readonly label?: string | undefined;
  readonly error?: string | undefined;
  readonly className?: string | undefined;
}

export function OtpInput({
  value,
  onChange,
  disabled = false,
  autoFocus = false,
  label,
  error,
  className,
}: OtpInputProps) {
  const id = useId();

  const handleChange = (newValue: string) => {
    const numericValue = newValue.replace(/\D/g, "");
    onChange(numericValue);
  };

  return (
    <div className={className}>
      {label && (
        <Label htmlFor={id} className="mb-3 block">
          {label}
        </Label>
      )}
      <InputOTP
        id={id}
        maxLength={6}
        value={value}
        onChange={handleChange}
        disabled={disabled}
        autoFocus={autoFocus}
        pattern="[0-9]*"
        inputMode="numeric"
      >
        <InputOTPGroup>
          <InputOTPSlot index={0} />
          <InputOTPSlot index={1} />
          <InputOTPSlot index={2} />
        </InputOTPGroup>
        <div role="separator" className="text-muted-foreground">
          <DotIcon className="h-4 w-4" />
        </div>
        <InputOTPGroup>
          <InputOTPSlot index={3} />
          <InputOTPSlot index={4} />
          <InputOTPSlot index={5} />
        </InputOTPGroup>
      </InputOTP>
      {error && (
        <div className="text-destructive mt-2 text-sm" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}

export type { OtpInputProps };
