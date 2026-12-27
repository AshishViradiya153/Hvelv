"use client";

import { useCallback, useMemo, useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { CommandInput } from "@hvelv/ui/components/commandInput";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@hvelv/ui/components/dropdownMenu";
import { Check, Globe, Languages } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import { usePersistLanguage } from "@/hooks/preferences/usePersistLanguage";
import { usePersistTimezone } from "@/hooks/preferences/usePersistTimezone";
import { detectedTzLabel } from "@/lib/constants/tzByLabel";
import { TZ_OPTIONS } from "@/lib/constants/tzOptions";
import {
  useLanguageOptions,
  useLanguageSelectLabels,
} from "@/lib/i18n/useLanguageSelectOptions";

/** Language/timezone controls for the user menu; need the route-scoped UserPreferencesProvider,
 * so dashboard shells mount them explicitly and public routes stay free of that client graph. */
export function UserPreferencesMenuItems() {
  const { t } = useLingui();

  const {
    currentTimezoneValue,
    changeTimezone,
    busy: tzBusy,
    systemValue,
  } = usePersistTimezone();
  const {
    currentLanguage,
    changeLanguage,
    busy: langBusy,
  } = usePersistLanguage();
  const languageOptions = useLanguageOptions();
  const languageLabels = useLanguageSelectLabels();

  const [tzQuery, setTzQuery] = useState("");
  const [langQuery, setLangQuery] = useState("");

  const systemZoneLabel = detectedTzLabel();

  const currentTzLabel = useMemo(() => {
    if (currentTimezoneValue === systemValue) return systemZoneLabel;
    const match = TZ_OPTIONS.find(
      (tzOption) => tzOption.value === currentTimezoneValue,
    );
    return match?.label ?? currentTimezoneValue;
  }, [currentTimezoneValue, systemValue, systemZoneLabel]);

  const currentLangLabel = useMemo(() => {
    const match = languageOptions.find(
      (languageOption) => languageOption.value === currentLanguage,
    );
    return match?.label ?? currentLanguage;
  }, [currentLanguage, languageOptions]);

  const filteredTzOptions = useMemo(() => {
    const query = tzQuery.trim().toLowerCase();
    if (!query) return TZ_OPTIONS;
    return TZ_OPTIONS.filter(
      (tzOption) =>
        tzOption.label.toLowerCase().includes(query) ||
        tzOption.value.toLowerCase().includes(query),
    );
  }, [tzQuery]);

  const filteredLangOptions = useMemo(() => {
    const query = langQuery.trim().toLowerCase();
    if (!query) return languageOptions;
    return languageOptions.filter((languageOption) => {
      const keywords = languageOption.keywords ?? [];
      return (
        languageOption.label.toLowerCase().includes(query) ||
        languageOption.value.toLowerCase().includes(query) ||
        keywords.some((keyword) => keyword.toLowerCase().includes(query))
      );
    });
  }, [langQuery, languageOptions]);

  const handleTzChange = useCallback(
    (value: string) => {
      if (tzBusy) return;
      void changeTimezone(value);
    },
    [changeTimezone, tzBusy],
  );

  const handleLangChange = useCallback(
    (value: string) => {
      if (langBusy) return;
      void changeLanguage(value);
    },
    [changeLanguage, langBusy],
  );

  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuSub
        onOpenChange={(open) => {
          if (!open) setLangQuery("");
        }}
      >
        <DropdownMenuSubTrigger className="gap-2 px-2 py-1.5">
          <Languages className="h-4 w-4 shrink-0" />
          <span className="min-w-0 truncate text-xs font-medium">
            {currentLangLabel}
          </span>
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent className="flex w-72 flex-col overflow-hidden p-0">
          <div className="shrink-0 border-b">
            <CommandInput
              placeholder={languageLabels.searchPlaceholder}
              value={langQuery}
              onChange={(e) => setLangQuery(e.target.value)}
              onKeyDown={(e) => e.stopPropagation()}
            />
          </div>
          <div className="max-h-56 overflow-y-auto p-1">
            {filteredLangOptions.length === 0 ? (
              <div className="text-muted-foreground px-2 py-4 text-center text-xs">
                <Trans>No results</Trans>
              </div>
            ) : (
              filteredLangOptions.map((opt) => (
                <DropdownMenuItem
                  key={opt.value}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-2 px-2 py-1.5",
                    langBusy && "pointer-events-none opacity-50",
                  )}
                  onSelect={() => handleLangChange(opt.value)}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {opt.icon ? (
                      <span className="shrink-0">{opt.icon}</span>
                    ) : null}
                    <span className="min-w-0 truncate text-xs">
                      {opt.label}
                    </span>
                  </div>
                  {currentLanguage === opt.value && (
                    <Check className="h-4 w-4 shrink-0" />
                  )}
                </DropdownMenuItem>
              ))
            )}
          </div>
        </DropdownMenuSubContent>
      </DropdownMenuSub>

      <DropdownMenuSeparator />
      <DropdownMenuSub
        onOpenChange={(open) => {
          if (!open) setTzQuery("");
        }}
      >
        <DropdownMenuSubTrigger className="items-start gap-2 px-2 py-1.5">
          <Globe className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="flex min-w-0 flex-col">
            <span className="text-xs font-medium">
              <Trans>Time zone</Trans>
            </span>
            <span className="text-muted-foreground truncate text-xs">
              {currentTzLabel}
            </span>
          </div>
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent className="flex w-72 flex-col overflow-hidden p-0">
          <div className="shrink-0 border-b">
            <CommandInput
              placeholder={t`Search time zones…`}
              value={tzQuery}
              onChange={(e) => setTzQuery(e.target.value)}
              onKeyDown={(e) => e.stopPropagation()}
            />
          </div>
          <div className="max-h-56 overflow-y-auto p-1">
            <DropdownMenuItem
              className={cn(
                "flex cursor-pointer items-center justify-between gap-2 px-2 py-1.5",
                tzBusy && "pointer-events-none opacity-50",
              )}
              onSelect={() => handleTzChange(systemValue)}
            >
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-xs">
                  <Trans>System settings</Trans>
                </span>
                <span className="text-muted-foreground truncate text-xs">
                  {systemZoneLabel}
                </span>
              </div>
              {currentTimezoneValue === systemValue && (
                <Check className="h-4 w-4 shrink-0" />
              )}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {filteredTzOptions.length === 0 ? (
              <div className="text-muted-foreground px-2 py-4 text-center text-xs">
                <Trans>No results</Trans>
              </div>
            ) : (
              filteredTzOptions.map((opt) => (
                <DropdownMenuItem
                  key={opt.value}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-2 px-2 py-1.5",
                    tzBusy && "pointer-events-none opacity-50",
                  )}
                  onSelect={() => handleTzChange(opt.value)}
                >
                  <span className="min-w-0 truncate text-xs">{opt.label}</span>
                  {currentTimezoneValue === opt.value && (
                    <Check className="h-4 w-4 shrink-0" />
                  )}
                </DropdownMenuItem>
              ))
            )}
          </div>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    </>
  );
}
