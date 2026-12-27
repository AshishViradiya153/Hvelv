import type { AppLocale } from "./appLocales.js";

/** The BCP-47 tag to hand to `Intl`. */
const INTL_LOCALES: Record<AppLocale, string> = {
  en: "en-US",
  "pseudo-en": "en-US",
  "af-ZA": "af-ZA",
  "ar-SA": "ar-SA",
  "ca-ES": "ca-ES",
  "cs-CZ": "cs-CZ",
  "da-DK": "da-DK",
  "de-DE": "de-DE",
  "el-GR": "el-GR",
  "es-ES": "es-ES",
  "fi-FI": "fi-FI",
  "fr-FR": "fr-FR",
  "he-IL": "he-IL",
  "hu-HU": "hu-HU",
  "it-IT": "it-IT",
  "ja-JP": "ja-JP",
  "ko-KR": "ko-KR",
  "nl-NL": "nl-NL",
  "no-NO": "nb-NO",
  "pl-PL": "pl-PL",
  "pt-BR": "pt-BR",
  "pt-PT": "pt-PT",
  "ro-RO": "ro-RO",
  "ru-RU": "ru-RU",
  "sr-Cyrl": "sr-RS",
  "sv-SE": "sv-SE",
  "tr-TR": "tr-TR",
  "uk-UA": "uk-UA",
};

export function intlLocale(locale: AppLocale): string {
  return INTL_LOCALES[locale];
}
