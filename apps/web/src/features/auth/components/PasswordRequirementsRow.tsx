"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { Checkbox } from "@hvelv/ui/components/checkbox";
import { cn } from "@hvelv/ui/lib/utils";

import {
  getPasswordChecks,
  type PasswordRequirementKey,
} from "@/features/auth/shared/password/passwordRequirements.ts";

const REQUIREMENT_ORDER: PasswordRequirementKey[] = [
  "number",
  "uppercase",
  "lowercase",
  "minLength",
];

function RequirementCheck({ met }: { met: boolean }) {
  return (
    <Checkbox
      checked={met}
      disabled
      tabIndex={-1}
      aria-hidden
      className="pointer-events-none"
    />
  );
}

interface PasswordRulesRowProps {
  password: string;
  className?: string | undefined;
}

export function PasswordRequirementsRow({
  password,
  className,
}: PasswordRulesRowProps) {
  const { t } = useLingui();
  const checks = useMemo(() => getPasswordChecks(password), [password]);

  const labels: Record<PasswordRequirementKey, string> = useMemo(
    () => ({
      number: t`Number`,
      uppercase: t`Uppercase letter`,
      lowercase: t`Lowercase letter`,
      minLength: t`8 chars`,
    }),
    [t],
  );

  return (
    <ul
      className={cn("flex flex-wrap items-center gap-x-2 gap-y-1", className)}
      aria-live="polite"
    >
      {REQUIREMENT_ORDER.map((key) => {
        const met = checks[key];
        return (
          <li key={key} className="flex items-center gap-1">
            <RequirementCheck met={met} />
            <span
              className={cn(
                "text-xs leading-none transition-colors",
                met ? "text-foreground" : "text-muted-foreground",
              )}
            >
              {labels[key]}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
