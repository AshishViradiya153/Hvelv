import {
  APP_LOCALES,
  SOURCE_LOCALE,
  type AppLocale,
} from "@hvelv/shared/lib/i18n/appLocales";

const localeKeysOrdered = Object.keys(APP_LOCALES) as AppLocale[];

function buildLanguageToLocaleMap(): Record<string, AppLocale> {
  const map: Record<string, AppLocale> = {};
  for (const locale of localeKeysOrdered) {
    const languagePart = locale.split("-")[0];
    const language = languagePart
      ? languagePart.toLowerCase()
      : locale.toLowerCase();
    const shouldSet = !Object.hasOwn(map, language) || locale === SOURCE_LOCALE;
    if (shouldSet) {
      map[language] = locale;
    }
  }
  return map;
}

const LANGUAGE_TO_LOCALE_MAP = buildLanguageToLocaleMap();

export function isValidLocale(value: string | null): value is AppLocale {
  if (value === null) return false;
  return Object.hasOwn(APP_LOCALES, value);
}

export function resolveLocaleDetection(raw: string | null): AppLocale | null {
  if (raw === null || raw.trim() === "") return null;
  const trimmed = raw.trim();
  if (Object.hasOwn(APP_LOCALES, trimmed)) return trimmed as AppLocale;

  for (const k of localeKeysOrdered) {
    if (k.toLowerCase() === trimmed.toLowerCase()) return k;
  }

  const languageCode = trimmed.split("-")[0]?.toLowerCase() ?? "";
  if (
    languageCode !== "" &&
    Object.hasOwn(LANGUAGE_TO_LOCALE_MAP, languageCode)
  ) {
    return LANGUAGE_TO_LOCALE_MAP[languageCode] as AppLocale;
  }

  return null;
}

export function normalizeLocale(raw: string | null): AppLocale {
  return resolveLocaleDetection(raw) ?? SOURCE_LOCALE;
}

type AcceptLanguageEntry = {
  tag: string;
  q: number;
};

/** (tag, q) pairs by priority; `q=0` exclusions dropped, default q=1. */
function parseAcceptLanguage(header: string | null): AcceptLanguageEntry[] {
  if (header === null || header.trim() === "") return [];

  return header
    .split(",")
    .map((part) => {
      const [tagRaw, ...params] = part.trim().split(";");
      const tag = tagRaw?.trim() ?? "";
      if (tag === "") return null;
      const qParam = params.find((param) =>
        param.trim().toLowerCase().startsWith("q="),
      );
      const q = qParam ? Number.parseFloat(qParam.trim().slice(2)) : 1;
      return { tag, q: Number.isFinite(q) ? q : 0 };
    })
    .filter(
      (entry): entry is AcceptLanguageEntry => entry !== null && entry.q > 0,
    )
    .sort((a, b) => b.q - a.q);
}

export function resolveAcceptLanguage(
  acceptLanguage: string | null,
): AppLocale | null {
  for (const { tag } of parseAcceptLanguage(acceptLanguage)) {
    const resolved = resolveLocaleDetection(tag);
    if (resolved !== null) return resolved;
  }
  return null;
}

export function resolveStoredLanguage(raw: string | null): AppLocale {
  if (raw === null || raw.trim() === "") return SOURCE_LOCALE;
  return normalizeLocale(raw);
}
