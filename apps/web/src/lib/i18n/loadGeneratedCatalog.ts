import type { Messages } from "@lingui/core";

import {
  SOURCE_LOCALE,
  type AppLocale,
} from "@hvelv/shared/lib/i18n/appLocales";

type CatalogModule = {
  messages: Messages;
};

type CatalogLoader = () => Promise<CatalogModule>;

const catalogLoaders = {
  en: () => import("../../../locales/generated/en.mjs"),
  "pseudo-en": () =>
    process.env.NODE_ENV === "development"
      ? import("../../../locales/generated/pseudo-en.mjs")
      : import("../../../locales/generated/en.mjs"),
  "af-ZA": () => import("../../../locales/generated/af-ZA.mjs"),
  "ar-SA": () => import("../../../locales/generated/ar-SA.mjs"),
  "ca-ES": () => import("../../../locales/generated/ca-ES.mjs"),
  "cs-CZ": () => import("../../../locales/generated/cs-CZ.mjs"),
  "da-DK": () => import("../../../locales/generated/da-DK.mjs"),
  "de-DE": () => import("../../../locales/generated/de-DE.mjs"),
  "el-GR": () => import("../../../locales/generated/el-GR.mjs"),
  "es-ES": () => import("../../../locales/generated/es-ES.mjs"),
  "fi-FI": () => import("../../../locales/generated/fi-FI.mjs"),
  "fr-FR": () => import("../../../locales/generated/fr-FR.mjs"),
  "he-IL": () => import("../../../locales/generated/he-IL.mjs"),
  "hu-HU": () => import("../../../locales/generated/hu-HU.mjs"),
  "it-IT": () => import("../../../locales/generated/it-IT.mjs"),
  "ja-JP": () => import("../../../locales/generated/ja-JP.mjs"),
  "ko-KR": () => import("../../../locales/generated/ko-KR.mjs"),
  "nl-NL": () => import("../../../locales/generated/nl-NL.mjs"),
  "no-NO": () => import("../../../locales/generated/no-NO.mjs"),
  "pl-PL": () => import("../../../locales/generated/pl-PL.mjs"),
  "pt-BR": () => import("../../../locales/generated/pt-BR.mjs"),
  "pt-PT": () => import("../../../locales/generated/pt-PT.mjs"),
  "ro-RO": () => import("../../../locales/generated/ro-RO.mjs"),
  "ru-RU": () => import("../../../locales/generated/ru-RU.mjs"),
  "sr-Cyrl": () => import("../../../locales/generated/sr-Cyrl.mjs"),
  "sv-SE": () => import("../../../locales/generated/sv-SE.mjs"),
  "tr-TR": () => import("../../../locales/generated/tr-TR.mjs"),
  "uk-UA": () => import("../../../locales/generated/uk-UA.mjs"),
} satisfies Record<AppLocale, CatalogLoader>;

export async function loadGeneratedCatalog(
  localeId: AppLocale,
): Promise<Messages> {
  const loader = Object.hasOwn(catalogLoaders, localeId)
    ? catalogLoaders[localeId]
    : catalogLoaders[SOURCE_LOCALE];

  try {
    const loaded: unknown = await loader();
    const { messages } = loaded as CatalogModule;
    return messages;
  } catch (error) {
    console.error(`Failed to load catalog for locale "${localeId}"`, error);

    if (localeId === SOURCE_LOCALE) {
      throw error;
    }

    const loaded: unknown = await catalogLoaders[SOURCE_LOCALE]();
    const { messages } = loaded as CatalogModule;
    return messages;
  }
}
