import { dateTimeFormat } from "./intlDateTimeFormat.js";

export function zonedDateKey(date: Date, timeZone?: string): string {
  if (timeZone) {
    return dateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  }
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function calendarDaysBetween(fromKey: string, toKey: string): number {
  const from = new Date(`${fromKey}T12:00:00.000Z`);
  const to = new Date(`${toKey}T12:00:00.000Z`);
  return Math.round((to.getTime() - from.getTime()) / 86400000);
}

function zonedYear(date: Date, timeZone?: string): string {
  return dateTimeFormat("en", {
    year: "numeric",
    ...(timeZone ? { timeZone } : {}),
  }).format(date);
}

export function formatDate(
  date: Date | string | number | undefined,
  opts: Intl.DateTimeFormatOptions = {},
) {
  if (!date) return "";

  try {
    const { timeZone, ...rest } = opts;
    return dateTimeFormat("en-US", {
      month: rest.month ?? "long",
      day: rest.day ?? "numeric",
      year: rest.year ?? "numeric",
      ...rest,
      ...(timeZone ? { timeZone } : {}),
    }).format(new Date(date));
  } catch {
    return "";
  }
}

export interface DisplayDateOptions {
  locale?: string | undefined;
  timeZone?: string | undefined;
  month?: Intl.DateTimeFormatOptions["month"] | undefined;
  day?: Intl.DateTimeFormatOptions["day"] | undefined;
  year?: Intl.DateTimeFormatOptions["year"] | false | undefined;
  /** Adds hours and minutes. */
  time?: boolean | undefined;
  /** Adds ":SS" seconds (with `time`). */
  seconds?: boolean | undefined;
  /** Two-digit hour ("09") instead of numeric ("9") when `time` is set. */
  hour2Digit?: boolean | undefined;
  /** 12-hour clock when true (default), 24-hour when false. */
  hour12?: boolean | undefined;
  /** Appends the zone: "(UTC)" or the zone's short name. */
  timeZoneLabel?: "none" | "suffix" | undefined;
}

function zoneLabel(timeZone: string, date: Date): string {
  if (timeZone === "UTC") return "UTC";
  try {
    return (
      dateTimeFormat("en", { timeZone, timeZoneName: "short" })
        .formatToParts(date)
        .find((part) => part.type === "timeZoneName")?.value ?? timeZone
    );
  } catch {
    return timeZone;
  }
}

/** Invalid input yields "" so a malformed row cannot break a page or email. */
export function formatDisplayDate(
  date: Date | string | number | undefined,
  options: DisplayDateOptions = {},
): string {
  const {
    locale = "en-US",
    timeZone,
    month = "short",
    day = "numeric",
    year = "numeric",
    time = false,
    seconds = false,
    hour2Digit = false,
    hour12 = true,
    timeZoneLabel = "none",
  } = options;

  if (!date) return "";
  const dateObj = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(dateObj.getTime())) return "";

  // Suffix label must match rendered zone: pin UTC when unset.
  const effectiveTimeZone =
    timeZone ?? (timeZoneLabel === "suffix" ? "UTC" : undefined);

  try {
    const formatted = dateTimeFormat(locale, {
      month,
      day,
      ...(year ? { year } : {}),
      ...(time
        ? {
            hour: hour2Digit ? "2-digit" : "numeric",
            minute: "2-digit",
            ...(seconds ? { second: "2-digit" } : {}),
            hour12,
          }
        : {}),
      ...(effectiveTimeZone ? { timeZone: effectiveTimeZone } : {}),
    }).format(dateObj);

    if (timeZoneLabel === "none") return formatted;
    return `${formatted} (${zoneLabel(effectiveTimeZone ?? "UTC", dateObj)})`;
  } catch {
    return "";
  }
}

/** UTC calendar day (`YYYY-MM-DD`), the unit daily dedupe keys are built on. */
export function dayKey(date?: Date | string | number | null): string {
  // NaN is falsy, so treat it as a present argument (and reject it below).
  const dateObj =
    date === undefined || date === null ? new Date() : new Date(date);
  if (Number.isNaN(dateObj.getTime())) return "";
  return dateObj.toISOString().slice(0, 10);
}

/** Fixed buckets: "just now", "Xm"/"Xh ago", "Yesterday", weekday, "Mon D", full date. */
export function formatRelativeTime(
  date: Date | string | number | null | undefined,
  options?: { timeZone?: string | undefined },
): string {
  if (!date) return "";

  try {
    const dateObj = new Date(date);
    if (Number.isNaN(dateObj.getTime())) return "";

    const timeZone = options?.timeZone;
    const now = new Date();
    const diffInSeconds = Math.floor(
      (now.getTime() - dateObj.getTime()) / 1000,
    );
    const absDiffInSeconds = Math.abs(diffInSeconds);
    const isFuture = diffInSeconds < 0;

    const intlOptions = timeZone ? { timeZone } : undefined;

    if (absDiffInSeconds < 60) {
      return "just now";
    }

    if (absDiffInSeconds < 3600) {
      const minutes = Math.floor(absDiffInSeconds / 60);
      return isFuture ? `in ${minutes}m` : `${minutes}m ago`;
    }

    if (absDiffInSeconds < 86400) {
      const hours = Math.floor(absDiffInSeconds / 3600);
      return isFuture ? `in ${hours}h` : `${hours}h ago`;
    }

    const dateKey = zonedDateKey(dateObj, timeZone);
    const nowKey = zonedDateKey(now, timeZone);
    const calendarDaysFromDateToNow = calendarDaysBetween(dateKey, nowKey);

    if (!isFuture && calendarDaysFromDateToNow === 1) {
      return "Yesterday";
    }
    if (isFuture && calendarDaysFromDateToNow === -1) {
      return "Tomorrow";
    }

    const calendarDaysApart = Math.abs(calendarDaysFromDateToNow);
    if (calendarDaysApart >= 2 && calendarDaysApart < 7) {
      return dateTimeFormat("en-US", {
        weekday: "long",
        ...intlOptions,
      }).format(dateObj);
    }

    if (zonedYear(dateObj, timeZone) === zonedYear(now, timeZone)) {
      return dateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        ...intlOptions,
      }).format(dateObj);
    }

    return dateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      ...intlOptions,
    }).format(dateObj);
  } catch {
    return "";
  }
}
