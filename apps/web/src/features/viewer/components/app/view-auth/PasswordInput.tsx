"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Input } from "@hvelv/ui/components/input";
import { Label } from "@hvelv/ui/components/label";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";

interface PasswordInputProps {
  id: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  disabled?: boolean | undefined;
  error?: string | null | undefined;
  isLoading?: boolean | undefined;
  hasValidSession?: boolean | undefined;
  required?: boolean | undefined;
}

export function PasswordInput({
  id,
  value,
  onChange,
  disabled = false,
  error,
  isLoading = false,
  hasValidSession = false,
  required = true,
}: PasswordInputProps) {
  const { t } = useLingui();

  if (hasValidSession) {
    return (
      <div className="space-y-2">
        <Label htmlFor={id}>
          <Trans>Password</Trans>
        </Label>
        <Tooltip>
          <TooltipTrigger asChild>
            <div>
              <Input
                id={id}
                type="password"
                placeholder={t`Enter password`}
                disabled={true}
                autoComplete="current-password"
                className={`h-12 w-full ${
                  error ? "border-destructive focus:border-destructive" : ""
                }`}
                value="••••••••"
                aria-invalid={!!error}
                aria-describedby={error ? "password-error" : undefined}
                required={required}
              />
            </div>
          </TooltipTrigger>
          <TooltipContent>
            <p>
              <Trans>Password verified from existing session</Trans>
            </p>
          </TooltipContent>
        </Tooltip>
        {error && (
          <div
            id="password-error"
            className="text-destructive flex items-center text-sm"
            role="alert"
          >
            {error}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>
        <Trans>Password</Trans>
      </Label>
      <Input
        id={id}
        type="password"
        placeholder={t`Enter password`}
        disabled={isLoading || disabled}
        autoComplete="current-password"
        className={`h-12 w-full ${
          error ? "border-destructive focus:border-destructive" : ""
        }`}
        value={value}
        onChange={onChange}
        aria-invalid={!!error}
        aria-describedby={error ? "password-error" : undefined}
        required={required}
      />
      {error && (
        <div
          id="password-error"
          className="text-destructive flex items-center text-sm"
          role="alert"
        >
          {error}
        </div>
      )}
    </div>
  );
}
