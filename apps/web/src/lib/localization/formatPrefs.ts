// Format prefs: null/"system" resolves by detection at read time.

export type DateFormatPref =
  "system" | "month-first" | "day-first" | "year-first";

export type TimeFormatPref = "system" | "hour12" | "hour24";

export type ResolvedDateFormat = Exclude<DateFormatPref, "system">;
export type ResolvedTimeFormat = Exclude<TimeFormatPref, "system">;

export const DATE_FORMAT_PREFS: readonly DateFormatPref[] = [
  "system",
  "month-first",
  "day-first",
  "year-first",
];

export const TIME_FORMAT_PREFS: readonly TimeFormatPref[] = [
  "system",
  "hour12",
  "hour24",
];

export function isDateFormatPref(
  value: string | null | undefined,
): value is DateFormatPref {
  return (
    value != null && (DATE_FORMAT_PREFS as readonly string[]).includes(value)
  );
}

export function isTimeFormatPref(
  value: string | null | undefined,
): value is TimeFormatPref {
  return (
    value != null && (TIME_FORMAT_PREFS as readonly string[]).includes(value)
  );
}

function browserLocale(override?: string): string {
  if (override) return override;
  try {
    return navigator.language || "en-US";
  } catch {
    return "en-US";
  }
}

/** 12-hour clock detection from the locale. */
export function detectHour12(locale?: string): boolean {
  try {
    const resolved = new Intl.DateTimeFormat(browserLocale(locale), {
      hour: "numeric",
    }).resolvedOptions();
    return resolved.hour12 ?? true;
  } catch {
    return true;
  }
}

/** Date field order detection from the locale's own formatting. */
export function detectDateFormat(locale?: string): ResolvedDateFormat {
  try {
    const parts = new Intl.DateTimeFormat(browserLocale(locale), {
      month: "2-digit",
      day: "2-digit",
      year: "numeric",
    }).formatToParts(new Date(Date.UTC(2024, 0, 15, 12, 0, 0)));
    const order = parts
      .filter(
        (part) =>
          part.type === "month" || part.type === "day" || part.type === "year",
      )
      .map((part) => part.type);
    if (order[0] === "year") return "year-first";
    if (order[0] === "day") return "day-first";
    return "month-first";
  } catch {
    return "month-first";
  }
}

// Monday-first locales (fallback when `weekInfo` is missing).
const MONDAY_FIRST_PREFIXES = [
  "de",
  "fr",
  "es",
  "it",
  "pt",
  "nl",
  "sv",
  "no",
  "da",
  "fi",
  "pl",
  "en-gb",
  "en-au",
  "en-nz",
];
const SATURDAY_FIRST_PREFIXES = ["ar", "he", "fa"];

/** Week start via Intl.Locale.weekInfo, else language table (0=Sun,1=Mon,6=Sat). */
export function detectWeekStartsOn(locale?: string): 0 | 1 | 6 {
  const tag = browserLocale(locale);
  try {
    const weekInfo = (
      new Intl.Locale(tag) as Intl.Locale & {
        weekInfo?: { firstDay?: number } | undefined;
      }
    ).weekInfo;
    if (weekInfo && typeof weekInfo.firstDay === "number") {
      if (weekInfo.firstDay === 1) return 1;
      if (weekInfo.firstDay === 6) return 6;
      return 0;
    }
  } catch {
    // Fall through to the language table.
  }
  const language = tag.toLowerCase();
  if (MONDAY_FIRST_PREFIXES.some((prefix) => language.startsWith(prefix))) {
    return 1;
  }
  if (SATURDAY_FIRST_PREFIXES.some((prefix) => language.startsWith(prefix))) {
    return 6;
  }
  return 0;
}

/** date-fns pattern for the resolved date format + clock. */
export function dateTimePattern(
  dateFormat: ResolvedDateFormat,
  hour12: boolean,
): string {
  const time = hour12 ? "hh:mm aa" : "HH:mm";
  if (dateFormat === "day-first") return `dd/MM/yyyy ${time}`;
  if (dateFormat === "year-first") return `yyyy-MM-dd ${time}`;
  return `MM/dd/yyyy ${time}`;
}

export function datePattern(dateFormat: ResolvedDateFormat): string {
  if (dateFormat === "day-first") return "dd/MM/yyyy";
  if (dateFormat === "year-first") return "yyyy-MM-dd";
  return "MM/dd/yyyy";
}
