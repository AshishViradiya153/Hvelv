/* @license Enterprise */

import { zonedDateKey } from "@hvelv/shared/lib/format";

// Reminder windows: no-card 1d, with-card 7d, yearly renewal 7d.
const TRIAL_REMINDER_DAYS_WITHOUT_CARD = 1;
export const TRIAL_REMINDER_DAYS_WITH_CARD = 7;
export const RENEWAL_REMINDER_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Calendar-day diff in zone; DST days still count as one. */
export function calendarDaysUntilInZone(
  from: Date,
  to: Date,
  timeZone: string,
): number {
  const dayMs = (d: Date) => {
    const [y, m, dd] = zonedDateKey(d, timeZone).split("-").map(Number);
    return Date.UTC(y ?? 0, (m ?? 1) - 1, dd ?? 1, 12);
  };
  return Math.round((dayMs(to) - dayMs(from)) / DAY_MS);
}

/** True when `now` falls in the given local hour in `timeZone` (send gate). */
export function isLocalHourInZone(
  now: Date,
  timeZone: string,
  hour: number,
): boolean {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      hour: "2-digit",
      hourCycle: "h23",
    }).formatToParts(now);
    const value = Number(
      parts.find((part) => part.type === "hour")?.value ?? -1,
    );
    return value === hour;
  } catch {
    return now.getUTCHours() === hour;
  }
}

export function trialReminderKind(
  daysUntilEnd: number,
  withCard: boolean,
): "ending" | "converting" | null {
  if (daysUntilEnd < 0) return null;
  const threshold = withCard
    ? TRIAL_REMINDER_DAYS_WITH_CARD
    : TRIAL_REMINDER_DAYS_WITHOUT_CARD;
  if (daysUntilEnd > threshold) return null;
  return withCard ? "converting" : "ending";
}

export function renewalReminderDue(daysUntilPeriodEnd: number): boolean {
  return daysUntilPeriodEnd >= 0 && daysUntilPeriodEnd <= RENEWAL_REMINDER_DAYS;
}
