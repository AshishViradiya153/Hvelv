"use client";

import { useMemo } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { useTheme } from "next-themes";

import { persistUiPreferences } from "@/lib/user-preferences/persistUiPreferences";

import { ExperienceIconChoiceCard } from "./ExperienceChoiceSettings";

export function AppearanceSettings() {
  const { t } = useLingui();
  const { theme, setTheme } = useTheme();

  const currentTheme = theme ?? "system";

  const selectTheme = (value: (typeof themeOptions)[number]["value"]) => {
    setTheme(value);
    persistUiPreferences({ theme: value });
  };

  const themeOptions = useMemo(
    () => [
      {
        value: "light" as const,
        label: t`Light`,
        preview: (
          <div className="flex h-16 w-16 items-center justify-center rounded-md border bg-white text-xl font-medium text-black transition-all">
            Aa
          </div>
        ),
      },
      {
        value: "dark" as const,
        label: t`Dark`,
        preview: (
          <div className="border-border bg-background flex h-16 w-16 items-center justify-center rounded-md border text-xl font-medium text-white transition-all">
            Aa
          </div>
        ),
      },
      {
        value: "system" as const,
        label: t`System settings`,
        preview: (
          <div className="flex overflow-hidden rounded-md border transition-all">
            <div className="flex h-16 w-16 flex-1 items-center justify-center border-r bg-white text-xl font-medium text-black">
              Aa
            </div>
            <div className="border-border bg-background flex h-16 w-16 flex-1 items-center justify-center border-l text-xl font-medium text-white">
              Aa
            </div>
          </div>
        ),
      },
    ],
    [t],
  );

  return (
    <ExperienceIconChoiceCard
      title={<Trans>Appearance</Trans>}
      description={
        <Trans>
          Choose how the app looks to you. You can select light mode, dark mode,
          or use your system settings.
        </Trans>
      }
      fieldLabel={<Trans>Theme</Trans>}
      value={currentTheme as (typeof themeOptions)[number]["value"]}
      options={themeOptions}
      onSelect={selectTheme}
      ariaLabelPrefix={t`theme`}
    />
  );
}
