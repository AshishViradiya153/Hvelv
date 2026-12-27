"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";

import { Check, X } from "@hvelv/ui/components/icons";

export function PlanFeatureValue({
  value,
  featureKey,
}: {
  value: string | number;
  featureKey?: string | undefined;
}): React.ReactNode {
  const { t } = useLingui();
  const stringValue = String(value);

  if (stringValue === "ENTERPRISE") {
    return (
      <span className="text-muted-foreground text-xs font-medium tracking-wide whitespace-nowrap uppercase">
        {t`Enterprise`}
      </span>
    );
  }

  // Keyed by the row key, not the display name: rewording a row must not
  // change how its value renders.
  if (
    featureKey === "userSeats" ||
    featureKey === "extraUsers" ||
    featureKey === "organizations" ||
    featureKey === "visitors"
  ) {
    return (
      <span className="text-foreground block truncate text-sm font-medium whitespace-nowrap">
        {stringValue}
      </span>
    );
  }

  if (stringValue === "0" || stringValue === "No") {
    return (
      <div className="flex items-center justify-center">
        <X className="text-muted-foreground h-4 w-4 shrink-0" aria-hidden />
        <span className="sr-only">{t`No`}</span>
      </div>
    );
  }

  if (stringValue === "1" || stringValue === "Yes") {
    return (
      <div className="flex items-center justify-center">
        <Check
          className="text-primary h-4 w-4 shrink-0"
          strokeWidth={2.5}
          aria-hidden
        />
        <span className="sr-only">{t`Yes`}</span>
      </div>
    );
  }

  return (
    <span
      className="text-foreground block truncate text-sm font-medium whitespace-nowrap"
      title={stringValue}
    >
      {stringValue}
    </span>
  );
}
