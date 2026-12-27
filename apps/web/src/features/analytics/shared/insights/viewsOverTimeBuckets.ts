import {
  viewsOverTimeIntervalFor,
  type ViewsOverTimeGranularity,
  type ViewsOverTimePoint,
} from "@/features/analytics/shared/insights/viewsOverTime";
import { dayStartUtc } from "@/lib/localization/calendarDay";
import { zonedDateKey } from "@/lib/localization/tz";

/** A chart beyond this many points stops being readable and the query stops being cheap. */
const MAX_VIEWS_OVER_TIME_BUCKETS = 1000;

/** Same local calendar bucket as the pipe's `toTimeZone` + interval truncation. */
function viewsOverTimeBucketLabel(
  date: Date,
  granularity: ViewsOverTimeGranularity,
  timeZone: string,
): string {
  const interval = viewsOverTimeIntervalFor(granularity);
  const wall = zonedWallParts(date, timeZone);
  if (interval === "hour") return formatNaive(naiveFromParts(wall), true);
  const naive = naiveFromParts(wall);
  if (interval === "week") {
    const weekday = naive.getUTCDay();
    naive.setUTCDate(naive.getUTCDate() - ((weekday + 6) % 7));
  }
  return formatNaive(naive, false);
}

/** Labels are wall-clock strings: arithmetic happens in UTC so host DST cannot repeat an hour. */
function parseNaive(label: string, hourly: boolean): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}))?$/.exec(label);
  if (!match) return new Date(Number.NaN);
  return new Date(
    Date.UTC(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      hourly ? Number(match[4] ?? 0) : 0,
    ),
  );
}

function formatNaive(date: Date, hourly: boolean): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  const day = `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
  return hourly ? `${day} ${pad(date.getUTCHours())}` : day;
}

type WallParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

/** Target-zone wall clock as fields; never uses host-local Date construction. */
function zonedWallParts(instant: Date, timeZone: string): WallParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const value = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value ?? "0");
  return {
    year: value("year"),
    month: value("month"),
    day: value("day"),
    hour: value("hour"),
    minute: value("minute"),
    second: value("second"),
  };
}

function naiveFromParts(parts: WallParts): Date {
  return new Date(
    Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
    ),
  );
}

/** Offset of the target zone at an instant, computed without host-local Date fields. */
function zonedOffsetMs(instant: Date, timeZone: string): number {
  return (
    naiveFromParts(zonedWallParts(instant, timeZone)).getTime() -
    instant.getTime()
  );
}

/** Convert wall-clock fields in `timeZone` to an instant, host timezone independent. */
function wallClockToInstant(date: Date, timeZone: string): Date {
  const naive = date.getTime();
  let instant = new Date(naive);
  const seen = new Set<number>();
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const next = naive - zonedOffsetMs(instant, timeZone);
    if (seen.has(next)) break;
    seen.add(next);
    instant = new Date(next);
  }
  return instant;
}

function nextBucketLabel(
  label: string,
  granularity: ViewsOverTimeGranularity,
): string {
  const interval = viewsOverTimeIntervalFor(granularity);
  const hourly = interval === "hour";
  const date = parseNaive(label, hourly);
  if (hourly) date.setUTCHours(date.getUTCHours() + 1);
  else if (interval === "week") date.setUTCDate(date.getUTCDate() + 7);
  else date.setUTCDate(date.getUTCDate() + 1);
  return formatNaive(date, hourly);
}

function hourExists(label: string, timeZone: string): boolean {
  const start = parseNaive(label, true).getTime();
  return [0, 30, 59].some(
    (minute) =>
      viewsOverTimeBucketLabel(
        wallClockToInstant(new Date(start + minute * 60_000), timeZone),
        "day",
        timeZone,
      ) === label,
  );
}

/** A calendar day exists in-zone if its first instant renders as itself (skipped dateline days do not). */
function dayExistsInZone(dayKey: string, timeZone: string): boolean {
  return zonedDateKey(dayStartUtc(dayKey, timeZone), timeZone) === dayKey;
}

/** Half-open local range; `until - 1ms` keeps a partial final bucket. */
export function viewsOverTimeBucketSequence(
  since: Date,
  until: Date,
  granularity: ViewsOverTimeGranularity,
  timeZone: string,
  maxBuckets = Number.POSITIVE_INFINITY,
): string[] {
  const first = viewsOverTimeBucketLabel(since, granularity, timeZone);
  const last = viewsOverTimeBucketLabel(
    new Date(until.getTime() - 1),
    granularity,
    timeZone,
  );
  const hourly = viewsOverTimeIntervalFor(granularity) === "hour";
  const labels: string[] = [];
  let cursor = first;
  while (cursor <= last && labels.length < maxBuckets) {
    if (hourly) {
      if (hourExists(cursor, timeZone)) labels.push(cursor);
    } else if (dayExistsInZone(cursor.slice(0, 10), timeZone)) {
      labels.push(cursor);
    }
    cursor = nextBucketLabel(cursor, granularity);
  }
  return labels;
}

export function viewsBucketWindow(
  since: Date,
  until: Date,
  granularity: ViewsOverTimeGranularity,
  timeZone: string,
): { labels: string[]; tooMany: boolean } {
  const labels = viewsOverTimeBucketSequence(
    since,
    until,
    granularity,
    timeZone,
    MAX_VIEWS_OVER_TIME_BUCKETS + 1,
  );
  return { labels, tooMany: labels.length > MAX_VIEWS_OVER_TIME_BUCKETS };
}

export function hasTooManyBuckets(
  granularity: ViewsOverTimeGranularity,
  since: Date,
  until: Date,
  timeZone: string,
): boolean {
  return viewsBucketWindow(since, until, granularity, timeZone).tooMany;
}

const VIEWS_GRANULARITY_ORDER: ViewsOverTimeGranularity[] = [
  "day",
  "week",
  "month",
];

/** Degrade to the coarsest interval that fits; `month` is the floor and can still be too dense. */
export function resolveViewsGranularity(
  requested: ViewsOverTimeGranularity,
  since: Date,
  until: Date,
  timeZone: string,
): ViewsOverTimeGranularity {
  const start = Math.max(0, VIEWS_GRANULARITY_ORDER.indexOf(requested));
  for (const candidate of VIEWS_GRANULARITY_ORDER.slice(start)) {
    if (!hasTooManyBuckets(candidate, since, until, timeZone)) return candidate;
  }
  return "month";
}

/** Zero-fill missing intervals so the area chart shows gaps as zeros. */
export function fillViewsOverTimeBuckets(
  labels: string[],
  rows: readonly ViewsOverTimePoint[],
): ViewsOverTimePoint[] {
  const byBucket = new Map(rows.map((row) => [row.bucket, row]));
  const points = labels.map((bucket) => ({
    bucket,
    views: byBucket.get(bucket)?.views ?? 0,
    visitors: byBucket.get(bucket)?.visitors ?? 0,
    newVisitors: byBucket.get(bucket)?.newVisitors ?? 0,
    returningVisitors: byBucket.get(bucket)?.returningVisitors ?? 0,
  }));

  const known = new Set(labels);
  for (const row of rows) {
    if (!known.has(row.bucket)) points.push(row);
  }
  return points.sort((a, b) => a.bucket.localeCompare(b.bucket));
}

/** Default lookback window per granularity, independent of the host timezone. */
export function defaultViewsOverTimeRange(
  granularity: ViewsOverTimeGranularity,
  timeZone: string,
  now: Date = new Date(),
): { start: Date; end: Date } {
  const wallClock = naiveFromParts(zonedWallParts(now, timeZone));

  const makeRange = (startWall: Date, endWall: Date) => {
    const start = wallClockToInstant(startWall, timeZone);
    const end = wallClockToInstant(endWall, timeZone);
    // Skipped calendar dates can collapse the wall-clock window; keep it open.
    return {
      start,
      end: end > start ? end : new Date(start.getTime() + 3_600_000),
    };
  };

  if (granularity === "day") {
    wallClock.setUTCMinutes(0, 0, 0);
    return makeRange(
      new Date(wallClock.getTime() - 23 * 3_600_000),
      new Date(wallClock.getTime() + 3_600_000),
    );
  }

  const days = granularity === "week" ? 7 : 30;
  wallClock.setUTCHours(0, 0, 0, 0);
  return makeRange(
    new Date(wallClock.getTime() - (days - 1) * 86_400_000),
    new Date(wallClock.getTime() + 86_400_000),
  );
}
