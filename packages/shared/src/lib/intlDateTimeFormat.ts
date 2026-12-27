const MAX_FORMATTERS = 256;
const formatters = new Map<string, Intl.DateTimeFormat>();

/** Cached `Intl.DateTimeFormat`; building one is expensive, so reuse per locale+options. */
export function dateTimeFormat(
  locales: string | string[],
  options?: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  const localeKey = Array.isArray(locales) ? locales.join(",") : locales;
  const key = options ? `${localeKey}\0${JSON.stringify(options)}` : localeKey;
  const cached = formatters.get(key);
  if (cached) return cached;

  const formatter = new Intl.DateTimeFormat(locales, options);
  if (formatters.size >= MAX_FORMATTERS) {
    const oldest = formatters.keys().next().value;
    if (oldest !== undefined) formatters.delete(oldest);
  }
  formatters.set(key, formatter);
  return formatter;
}
