import "server-only";

import { cache } from "react";
import { cookies, headers } from "next/headers";
import { setupI18n, type I18n, type Messages } from "@lingui/core";

import {
  SOURCE_LOCALE,
  type AppLocale,
} from "@hvelv/shared/lib/i18n/appLocales";

import { serverPrefsFields } from "@/lib/user-preferences/serverUserPreferences";

import { loadGeneratedCatalog } from "./loadGeneratedCatalog";
import { LOCALE_STORAGE_KEY } from "./localeStorage";
import {
  resolveAcceptLanguage,
  resolveLocaleDetection,
} from "./normalizeLocale";

type ServerLinguiCatalog = {
  locale: AppLocale;
  messages: Messages;
  i18n: I18n;
};

const createServerLinguiCatalog = cache(
  async (): Promise<ServerLinguiCatalog> => {
    const locale = await detectServerLocale();
    const messages = await loadGeneratedCatalog(locale);

    const i18n = setupI18n({
      locale,
      messages: { [locale]: messages },
    });

    return { locale, messages, i18n };
  },
);

/** Precedence: cookie → user prefs → Accept-Language; invalid candidates fall through. */
async function detectServerLocale(): Promise<AppLocale> {
  const jar = await cookies();
  const cookieLocale = resolveLocaleDetection(
    jar.get(LOCALE_STORAGE_KEY)?.value ?? null,
  );
  if (cookieLocale !== null) return cookieLocale;

  const prefs = await serverPrefsFields();
  const prefsLocale = prefs?.language
    ? resolveLocaleDetection(prefs.language)
    : null;
  if (prefsLocale !== null) return prefsLocale;

  const headerList = await headers();
  const headerLocale = resolveAcceptLanguage(headerList.get("accept-language"));
  if (headerLocale !== null) return headerLocale;

  return SOURCE_LOCALE;
}

export async function getServerLinguiCatalog(): Promise<ServerLinguiCatalog> {
  return createServerLinguiCatalog();
}
