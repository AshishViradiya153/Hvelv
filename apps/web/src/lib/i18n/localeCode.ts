import type { AppLocale } from "@hvelv/shared/lib/i18n/appLocales";

const LOCALE_COUNTRY_OVERRIDES: Partial<Record<AppLocale, string>> = {
  en: "US",
  "sr-Cyrl": "RS",
};

export function getLocaleCountryCode(locale: AppLocale): string | null {
  if (locale === "pseudo-en") return null;

  const override = LOCALE_COUNTRY_OVERRIDES[locale];
  if (override) return override;

  const segment = locale.split("-").pop();
  if (segment && /^[A-Za-z]{2}$/.test(segment)) {
    return segment.toUpperCase();
  }

  return null;
}
