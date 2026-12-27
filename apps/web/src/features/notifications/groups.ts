import { formatInTimeZone } from "date-fns-tz";

import type { Notification } from "./hooks/useNotifications";

/** Feed sections, oldest bucket last. */
const DAY_GROUP_ORDER = [
  "today",
  "yesterday",
  "thisWeek",
  "lastWeek",
  "earlier",
] as const;

export type DayGroupId = (typeof DAY_GROUP_ORDER)[number];

export interface DayGroup {
  id: DayGroupId;
  items: Notification[];
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/** Day key in zone (or browser-local); must match row labels' zone. */
function dayKey(date: Date, timeZone?: string): string {
  if (timeZone) {
    return formatInTimeZone(date, timeZone, "yyyy-MM-dd");
  }
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** Whole calendar days from `fromKey` to `toKey` (noon-anchored UTC math). */
function calendarDaysBetween(fromKey: string, toKey: string): number {
  const from = Date.parse(`${fromKey}T12:00:00.000Z`);
  const to = Date.parse(`${toKey}T12:00:00.000Z`);
  return Math.round((to - from) / 86_400_000);
}

function bucketOf(daysAgo: number): DayGroupId {
  if (daysAgo <= 0) return "today";
  if (daysAgo === 1) return "yesterday";
  if (daysAgo <= 6) return "thisWeek";
  if (daysAgo <= 13) return "lastWeek";
  return "earlier";
}

/** Buckets a newest-first feed into date sections, dropping empty ones. */
export function groupByDay(
  items: Notification[],
  now = new Date(),
  timeZone?: string,
): DayGroup[] {
  const todayKey = dayKey(now, timeZone);
  const groups = new Map<DayGroupId, Notification[]>();
  for (const item of items) {
    const created = new Date(item.createdAt);
    // An unparseable timestamp has no day bucket; `formatInTimeZone` would
    // throw a RangeError and the local fallback would bucket "NaN-NaN-NaN".
    const id = Number.isNaN(created.getTime())
      ? "earlier"
      : bucketOf(calendarDaysBetween(dayKey(created, timeZone), todayKey));
    const bucket = groups.get(id) ?? [];
    bucket.push(item);
    groups.set(id, bucket);
  }
  return DAY_GROUP_ORDER.filter((id) => groups.has(id)).map((id) => ({
    id,
    items: groups.get(id) ?? [],
  }));
}
