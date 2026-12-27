"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { setupI18n, type I18n, type Messages } from "@lingui/core";
import { I18nProvider } from "@lingui/react";

import type { AppLocale } from "@hvelv/shared/lib/i18n/appLocales";
import {
  localeToHtmlDir,
  localeToHtmlLang,
} from "@hvelv/shared/lib/i18n/localeToHtmlLang";

import { dynamicActivate } from "@/lib/i18n/dynamicActivate";
import { setLocaleLocalStorage } from "@/lib/i18n/localeStorage";
import { resolveLocaleDetection } from "@/lib/i18n/normalizeLocale";

type LocaleCtx = {
  locale: AppLocale;
  activateLocale: (locale: string) => Promise<AppLocale>;
};

const LocaleCtx = createContext<LocaleCtx | null>(null);

export function useLocaleActivation(): LocaleCtx {
  const value = useContext(LocaleCtx);
  if (value === null) {
    throw new Error(
      "useLocaleActivation must be used within LinguiClientProvider",
    );
  }
  return value;
}

type LinguiClientProviderProps = {
  children: ReactNode;
  initialLocale: AppLocale;
  initialMessages: Messages;
};

export function LinguiClientProvider({
  children,
  initialLocale,
  initialMessages,
}: LinguiClientProviderProps) {
  const [i18n] = useState<I18n>(() =>
    setupI18n({
      locale: initialLocale,
      messages: { [initialLocale]: initialMessages },
    }),
  );

  const subscribe = useCallback(
    (onStoreChange: () => void) => i18n.on("change", onStoreChange),
    [i18n],
  );
  const getSnapshot = useCallback(() => i18n.locale as AppLocale, [i18n]);
  const getServerSnapshot = useCallback(() => initialLocale, [initialLocale]);
  const locale = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const prevServerLocale = useRef(initialLocale);

  const activateLocale = useCallback(
    async (next: string): Promise<AppLocale> => {
      const resolved = await dynamicActivate(i18n, next);
      if (resolved === (i18n.locale as AppLocale)) {
        setLocaleLocalStorage(resolved);
      }
      return resolved;
    },
    [i18n],
  );

  useEffect(() => {
    const urlLocale = resolveLocaleDetection(
      new URLSearchParams(window.location.search).get("locale"),
    );
    if (urlLocale !== null) {
      void activateLocale(urlLocale);
    }
  }, [activateLocale]);

  useEffect(() => {
    document.documentElement.lang = localeToHtmlLang(locale);
    document.documentElement.dir = localeToHtmlDir(locale);
  }, [locale]);

  useEffect(() => {
    if (prevServerLocale.current === initialLocale) return;
    prevServerLocale.current = initialLocale;
    void activateLocale(initialLocale);
  }, [initialLocale, activateLocale]);

  const contextValue = useMemo(
    () => ({ locale, activateLocale }),
    [locale, activateLocale],
  );

  return (
    <I18nProvider i18n={i18n}>
      <LocaleCtx.Provider value={contextValue}>{children}</LocaleCtx.Provider>
    </I18nProvider>
  );
}
