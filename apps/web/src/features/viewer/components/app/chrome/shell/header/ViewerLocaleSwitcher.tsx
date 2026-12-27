"use client";

import { useCallback } from "react";
import { useLingui } from "@lingui/react/macro";

import { buttonVariants } from "@hvelv/ui/components/buttonVariants";
import { Languages } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";
import { usePersistLanguage } from "@/hooks/preferences/usePersistLanguage";
import { normalizeLocale } from "@/lib/i18n/normalizeLocale";
import {
  useLanguageOptions,
  useLanguageSelectLabels,
} from "@/lib/i18n/useLanguageSelectOptions";

type ViewerLocaleSwitcherProps = {
  className?: string | undefined;
  variant?: "floating" | "inline" | undefined;
};

const iconTriggerClassName = cn(
  // eslint-disable-next-line shadcn/require-static-classes -- cross-package cva templates are not statically resolvable
  buttonVariants({ variant: "secondary", size: "sm" }),
  "h-8 shrink-0 shadow-xs data-[state=open]:bg-muted/60",
  "[&_svg]:!size-4",
);

export function ViewerLocaleSwitcher({
  className,
  variant = "floating",
}: ViewerLocaleSwitcherProps) {
  const { t } = useLingui();
  const labels = useLanguageSelectLabels();
  const { currentLanguage, changeLanguage } = usePersistLanguage();
  const options = useLanguageOptions();

  const onValueChange = useCallback(
    async (nextRaw: string | null) => {
      if (nextRaw == null) return;
      const next = normalizeLocale(nextRaw);
      if (next === currentLanguage) return;
      await changeLanguage(next);
    },
    [currentLanguage, changeLanguage],
  );

  const changeLanguageLabel = t`Change language`;

  const dropdown = (
    <DropdownSelect
      value={currentLanguage}
      placeholder={
        variant === "inline" ? changeLanguageLabel : labels.viewerPlaceholder
      }
      searchPlaceholder={labels.searchPlaceholder}
      options={options}
      showChevron={false}
      matchTriggerWidth={false}
      contentAlign="end"
      contentClassName="w-64"
      triggerClassName={iconTriggerClassName}
      renderTrigger={() => <Languages className="h-4 w-4" aria-hidden />}
      onValueChange={(value) => {
        void onValueChange(value);
      }}
    />
  );

  if (variant === "inline") {
    return (
      <div className={cn("flex shrink-0 items-center self-center", className)}>
        {dropdown}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "pointer-events-none fixed top-3 right-3 z-50 flex items-center justify-end sm:top-4 sm:right-4",
        className,
      )}
    >
      <div className="pointer-events-auto flex items-center">{dropdown}</div>
    </div>
  );
}
