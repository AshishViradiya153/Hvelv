"use client";

import type { AppLocale } from "@hvelv/shared/lib/i18n/appLocales";
import { buttonVariants } from "@hvelv/ui/components/buttonVariants";
import { Languages } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";
import { useLocaleActivation } from "@/components/providers/LinguiClientProvider";
import {
  useLanguageOptions,
  useLanguageSelectLabels,
} from "@/lib/i18n/useLanguageSelectOptions";

const localeTriggerClass = cn(
  buttonVariants({ variant: "secondary", size: "icon" }),
  "h-8 w-8 shrink-0 p-0 shadow-xs data-[state=open]:bg-muted/60",
);

/** Language picker for public/auth pages only; never imported by app routes. */
export function PublicLocaleSwitcher({
  anchored = false,
  onLocaleChange,
}: {
  anchored?: boolean | undefined;
  /** Optional persistence hook for callers with an authenticated session. */
  onLocaleChange?: ((locale: AppLocale) => void | Promise<void>) | undefined;
}) {
  const { locale, activateLocale } = useLocaleActivation();
  const labels = useLanguageSelectLabels();
  const options = useLanguageOptions();

  const dropdown = (
    <DropdownSelect
      value={locale}
      placeholder={labels.viewerPlaceholder}
      searchPlaceholder={labels.searchPlaceholder}
      options={options}
      showChevron={false}
      matchTriggerWidth={false}
      contentAlign="end"
      contentClassName="w-64"
      triggerClassName={localeTriggerClass}
      renderTrigger={() => <Languages aria-hidden />}
      onValueChange={(value) => {
        if (!value) return;
        void (async () => {
          const resolved = await activateLocale(value);
          await onLocaleChange?.(resolved);
        })();
      }}
    />
  );

  if (!anchored) return dropdown;

  return (
    <div className="pointer-events-none absolute top-0 right-0 z-10 p-3">
      <div className="pointer-events-auto">{dropdown}</div>
    </div>
  );
}
