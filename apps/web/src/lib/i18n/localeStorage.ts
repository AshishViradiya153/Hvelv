import type { AppLocale } from "@hvelv/shared/lib/i18n/appLocales";

/** Spec §J - single key mirrored for Lingui + cold start detection. */
export const LOCALE_STORAGE_KEY = "locale";

const COOKIE_MAX_AGE_ONE_YEAR = 60 * 60 * 24 * 365;

function setLocaleCookie(locale: AppLocale): void {
  if (typeof document === "undefined") return;
  document.cookie = `${LOCALE_STORAGE_KEY}=${encodeURIComponent(locale)}; Path=/; Max-Age=${COOKIE_MAX_AGE_ONE_YEAR}; SameSite=Lax`;
}

export function setLocaleLocalStorage(locale: AppLocale): void {
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    /* private mode / quota */
  }
  setLocaleCookie(locale);
}
