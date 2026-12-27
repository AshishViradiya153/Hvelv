import type { AppLocale } from "./appLocales.js";

const RTL_LOCALES = new Set<AppLocale>(["ar-SA", "he-IL"]);

/** BCP 47 language tag for `<html lang>` in emails and static shells. */
export function localeToHtmlLang(locale: string): string {
  if (locale === "en" || locale === "pseudo-en") {
    return "en";
  }
  if (locale === "sr-Cyrl") {
    return "sr";
  }
  const primary = locale.split("-")[0];
  return primary?.toLowerCase() ?? "en";
}

export function localeToHtmlDir(locale: string): "ltr" | "rtl" {
  return RTL_LOCALES.has(locale as AppLocale) ? "rtl" : "ltr";
}

/** OpenGraph `og:locale` value (BCP 47 with `_`) for a resolved app locale. */
export function localeToOgLocale(locale: AppLocale): string {
  if (locale === "en" || locale === "pseudo-en") return "en_US";
  if (locale === "sr-Cyrl") return "sr";
  return locale.replace("-", "_");
}
