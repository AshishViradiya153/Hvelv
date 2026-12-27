/* @license Enterprise */

"use client";

import { useLingui } from "@lingui/react/macro";

import { Eye, EyeOff } from "@hvelv/ui/components/icons";
import { Input } from "@hvelv/ui/components/input";

interface SecretFieldProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean | undefined;
  autoComplete?: string | undefined;
  showValue: boolean;
  onToggleShow: () => void;
}

export function SecretField({
  value,
  onChange,
  disabled,
  autoComplete,
  showValue,
  onToggleShow,
}: SecretFieldProps) {
  const { t } = useLingui();

  return (
    <div className="relative">
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        type={showValue ? "text" : "password"}
        autoComplete={autoComplete}
        disabled={disabled}
        className="pr-10"
      />
      <button
        type="button"
        onClick={onToggleShow}
        disabled={disabled}
        className="text-muted-foreground hover:text-foreground absolute top-1/2 right-3 -translate-y-1/2 transition-colors"
        aria-label={showValue ? t`Hide access key` : t`Show access key`}
      >
        {showValue ? (
          <EyeOff className="h-4 w-4" />
        ) : (
          <Eye className="h-4 w-4" />
        )}
      </button>
    </div>
  );
}
