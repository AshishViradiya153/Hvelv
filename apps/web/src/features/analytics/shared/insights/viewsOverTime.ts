export const VIEW_GRANULARITIES = ["day", "week", "month"] as const;

export type ViewsOverTimeGranularity = (typeof VIEW_GRANULARITIES)[number];

/** What one point on the chart represents for each tab. */
export type ViewsOverTimeInterval = "hour" | "day" | "week";

export function viewsOverTimeIntervalFor(
  granularity: ViewsOverTimeGranularity,
): ViewsOverTimeInterval {
  return granularity === "day"
    ? "hour"
    : granularity === "week"
      ? "day"
      : "week";
}

export interface ViewsOverTimePoint {
  /** Local calendar date of the bucket, `YYYY-MM-DD`. */
  bucket: string;
  views: number;
  visitors: number;
  newVisitors: number;
  returningVisitors: number;
}

export interface ViewsOverTime {
  series: ViewsOverTimePoint[];
  granularity: ViewsOverTimeGranularity;
  totalViews: number;
}

export function isViewsOverTimeGranularity(
  value: string | null | undefined,
): value is ViewsOverTimeGranularity {
  return value === "day" || value === "week" || value === "month";
}

/** Normalize both deployed time-key spellings to a calendar date. */
export function normalizeViewsBucket(raw: string | undefined): string {
  if (!raw) return "";
  const month = /^(\d{4})-(\d{2})$/.exec(raw);
  if (month && Number(month[2]) >= 1 && Number(month[2]) <= 12) {
    return `${raw}-01`;
  }
  return isViewsOverTimeBucket(raw) ? raw : "";
}

function mondayOf(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

/** Month-start buckets (pipe skew) -> Monday, matching JS labels. */
export function rewriteMonthStartBucket<T extends { bucket: string }>(
  row: T,
  granularity: ViewsOverTimeGranularity,
): T {
  if (granularity === "month" && /^\d{4}-\d{2}-01$/.test(row.bucket)) {
    return { ...row, bucket: mondayOf(row.bucket) };
  }
  return row;
}

export function isViewsOverTimeBucket(value: string): boolean {
  const bucket = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}))?$/.exec(value);
  if (!bucket) return false;
  const year = Number(bucket[1]);
  const month = Number(bucket[2]);
  const date = Number(bucket[3]);
  const hour = bucket[4] === undefined ? 0 : Number(bucket[4]);
  if (month < 1 || month > 12 || date < 1 || hour < 0 || hour > 23) {
    return false;
  }
  const lastDay = new Date(0);
  lastDay.setUTCFullYear(year, month, 0);
  return date <= lastDay.getUTCDate();
}
