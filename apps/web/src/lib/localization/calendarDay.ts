import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

import { zonedDateKey } from "@/lib/localization/tz";

const CALENDAR_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const HOUR_MS = 3_600_000;
const SEARCH_WINDOW_MS = 48 * HOUR_MS;

function calendarParts(value: string): [number, number, number] | null {
  const match = CALENDAR_DAY.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const wall = new Date(Date.UTC(year, month - 1, day));
  if (
    wall.getUTCFullYear() !== year ||
    wall.getUTCMonth() !== month - 1 ||
    wall.getUTCDate() !== day
  ) {
    return null;
  }
  return [year, month, day];
}

export function isCalendarDay(value: string): boolean {
  return calendarParts(value) !== null;
}

function formatDayKey(date: Date): string {
  const year = String(date.getUTCFullYear()).padStart(4, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Calendar arithmetic on a `YYYY-MM-DD` key (host-zone independent). */
export function addCalendarDays(day: string, delta: number): string {
  const parts = calendarParts(day);
  if (!parts) throw new Error(`Invalid calendar day: ${day}`);
  return formatDayKey(
    new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + delta)),
  );
}

/** First instant with zoned date >= day (nonexistent/ambiguous midnight, skipped days). */
function firstInstantOfDay(day: string, timeZone: string, near: Date): Date {
  const nearMs = near.getTime();
  let lo = nearMs - SEARCH_WINDOW_MS;
  let hi = nearMs + SEARCH_WINDOW_MS;
  for (let i = 0; i < 10 && zonedDateKey(new Date(lo), timeZone) >= day; i++) {
    lo -= SEARCH_WINDOW_MS;
  }
  for (let i = 0; i < 10 && zonedDateKey(new Date(hi), timeZone) < day; i++) {
    hi += SEARCH_WINDOW_MS;
  }
  while (hi - lo > 1) {
    const mid = lo + Math.floor((hi - lo) / 2);
    if (zonedDateKey(new Date(mid), timeZone) >= day) {
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return new Date(hi);
}

/** Start of calendar day `YYYY-MM-DD` in `timeZone`, as UTC instant. */
export function dayStartUtc(day: string, timeZone: string): Date {
  const parts = calendarParts(day);
  if (!parts) throw new Error(`Invalid calendar day: ${day}`);
  const wall = new Date(0);
  wall.setFullYear(parts[0], parts[1] - 1, parts[2]);
  wall.setHours(0, 0, 0, 0);
  const candidate = fromZonedTime(wall, timeZone);
  const isWallMidnight =
    formatInTimeZone(candidate, timeZone, "yyyy-MM-dd HH:mm") ===
    `${day} 00:00`;
  // date-fns-tz misresolves nonexistent/ambiguous midnight; verify both.
  if (
    isWallMidnight &&
    zonedDateKey(new Date(candidate.getTime() - 1), timeZone) < day
  ) {
    return candidate;
  }
  return firstInstantOfDay(day, timeZone, candidate);
}

/** Half-open [day, nextDay) in zone as UTC instants. */
export function dayBoundsUtc(
  day: string,
  timeZone: string,
): { start: Date; endExclusive: Date } {
  return {
    start: dayStartUtc(day, timeZone),
    endExclusive: dayStartUtc(addCalendarDays(day, 1), timeZone),
  };
}

/** Exclusive end covering the named day (picker parity). */
export function dayAsExclusiveEndUtc(day: string, timeZone: string): Date {
  return dayStartUtc(addCalendarDays(day, 1), timeZone);
}

export function nextMidnightUtc(instant: Date, timeZone: string): Date {
  return dayStartUtc(
    addCalendarDays(zonedDateKey(instant, timeZone), 1),
    timeZone,
  );
}
