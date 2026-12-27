import { format, parseISO } from "date-fns";

/** Default display pattern (date-fns tokens). */
export const DEFAULT_TIMESTAMP_FORMAT = "dd MMM yy HH:mm:ss";

const unixMicroToIsoTimestamp = (unix: string | number): string => {
  return new Date(Number(unix) / 1000).toISOString();
};

const isUnixMicro = (unix: string | number): boolean => {
  const digitLength = String(unix).length === 16;
  const isNumeric = !Number.isNaN(Number(unix));
  return isNumeric && digitLength;
};

/** Zone-less strings are treated as UTC. */
export function parseUtcToDate(utcTimestamp: string | number): Date {
  const timestamp = isUnixMicro(utcTimestamp)
    ? unixMicroToIsoTimestamp(utcTimestamp)
    : utcTimestamp;

  if (typeof timestamp === "number") {
    return new Date(timestamp);
  }

  const text = String(timestamp).trim();
  if (/[zZ]|[+-]\d{2}:?\d{2}$/.test(text)) {
    return parseISO(text);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return parseISO(`${text}T00:00:00Z`);
  }
  return parseISO(`${text}Z`);
}

const UTC_MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const UTC_MONTHS_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const UTC_WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const UTC_WEEKDAYS_LONG = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

function tokenAt(tokens: readonly string[], index: number): string {
  const token = tokens[index];
  if (token === undefined) {
    throw new RangeError(`Date token index out of range: ${index}`);
  }
  return token;
}

// Direct UTC fields; local construction breaks in the runtime DST gap.
export function formatUtc(date: Date, pattern: string): string {
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  const weekday = date.getUTCDay();
  const hour24 = date.getUTCHours();
  const hour12 = hour24 % 12 || 12;
  const minute = date.getUTCMinutes();
  const second = date.getUTCSeconds();
  const tokens: Record<string, string> = {
    yyyy: String(year).padStart(4, "0"),
    yy: pad2(Math.abs(year) % 100),
    MMMM: tokenAt(UTC_MONTHS_LONG, month),
    MMM: tokenAt(UTC_MONTHS_SHORT, month),
    MM: pad2(month + 1),
    M: String(month + 1),
    dd: pad2(day),
    d: String(day),
    EEEE: tokenAt(UTC_WEEKDAYS_LONG, weekday),
    EEE: tokenAt(UTC_WEEKDAYS_SHORT, weekday),
    HH: pad2(hour24),
    H: String(hour24),
    hh: pad2(hour12),
    h: String(hour12),
    mm: pad2(minute),
    m: String(minute),
    ss: pad2(second),
    s: String(second),
    SSS: String(date.getUTCMilliseconds()).padStart(3, "0"),
    a: hour24 >= 12 ? "PM" : "AM",
  };
  return pattern.replace(
    /yyyy|yy|MMMM|MMM|MM|M|dd|d|EEEE|EEE|HH|H|hh|h|mm|m|ss|s|SSS|a/g,
    (token) => tokens[token] ?? token,
  );
}

export type Timestamp = {
  utcTimestamp: string | number;
  format?: string | undefined;
};

export const formatTimestampLocal = ({
  utcTimestamp,
  format: pattern = DEFAULT_TIMESTAMP_FORMAT,
}: Timestamp) => {
  // Instant from UTC parse; format() uses the runtime local timezone.
  return format(parseUtcToDate(utcTimestamp), pattern);
};
