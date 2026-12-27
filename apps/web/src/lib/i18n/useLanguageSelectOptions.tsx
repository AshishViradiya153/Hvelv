"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import {
  APP_LOCALES,
  isPseudoLocale,
  type AppLocale,
} from "@hvelv/shared/lib/i18n/appLocales";

import type { DropdownItemOption } from "@/components/common/forms/DropdownSelect";
import { getLocaleCountryCode } from "@/lib/i18n/localeCode";
import { LocaleFlag } from "@/lib/i18n/localeFlag";

function selectableAppLocales(): AppLocale[] {
  const showPseudo = process.env.NODE_ENV === "development";
  return (Object.keys(APP_LOCALES) as AppLocale[]).filter(
    (loc) => showPseudo || !isPseudoLocale(loc),
  );
}

export function useLanguageSelectLabels() {
  const { t } = useLingui();

  return useMemo(
    () => ({
      selectPlaceholder: t`Select a language`,
      viewerPlaceholder: t`Change language`,
      searchPlaceholder: t`Search languages…`,
    }),
    [t],
  );
}

export function useLanguageOptions(): DropdownItemOption[] {
  const { i18n, t } = useLingui();
  const displayNamesLocale = i18n.locale === "pseudo-en" ? "en" : i18n.locale;

  return useMemo(() => {
    const dn = new Intl.DisplayNames(displayNamesLocale, {
      type: "language",
    });
    const mapped = selectableAppLocales().map((code) => {
      let label: string;
      if (code === "pseudo-en") {
        label = t`Pseudo English (development)`;
      } else {
        try {
          label = dn.of(code) ?? code;
        } catch {
          label = code;
        }
      }
      const countryCode = getLocaleCountryCode(code);
      return {
        value: code,
        label,
        icon: <LocaleFlag locale={code} />,
        keywords: countryCode ? [code, countryCode] : [code],
      };
    });
    mapped.sort((a, b) =>
      a.label.localeCompare(b.label, displayNamesLocale, {
        sensitivity: "base",
      }),
    );
    return mapped;
  }, [displayNamesLocale, t]);
}
