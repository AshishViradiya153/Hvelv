"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Input } from "@hvelv/ui/components/input";
import { Label } from "@hvelv/ui/components/label";

interface FirstNameInputProps {
  id: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  disabled?: boolean | undefined;
  isLoading?: boolean | undefined;
  required?: boolean | undefined;
}

export function FirstNameInput({
  id,
  value,
  onChange,
  disabled = false,
  isLoading = false,
  required = true,
}: FirstNameInputProps) {
  const { t } = useLingui();

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>
        <Trans>Name</Trans>
      </Label>
      <Input
        id={id}
        type="text"
        placeholder={t`Enter your name`}
        disabled={isLoading || disabled}
        autoComplete="name"
        className="h-12 w-full"
        value={value}
        onChange={onChange}
        required={required}
      />
    </div>
  );
}
