import { format } from "date-fns";

import type { ChartConfig } from "@hvelv/ui/components/chart";

import type {
  ViewsOverTimeGranularity,
  ViewsOverTimePoint,
} from "@/features/analytics/shared/insights/viewsOverTime";
import { ANALYTICS_CHART_COLORS } from "@/features/analytics/shared/utils/chartColors";

export const VIEWS_OVER_TIME_KEYS = [
  "views",
  "visitors",
  "newVisitors",
  "returningVisitors",
] as const;

export function viewsOverTimeChartConfig(labels: {
  views: string;
  visitors: string;
  newVisitors: string;
  returningVisitors: string;
}): ChartConfig {
  // Four hues with wide separation: overlapping translucent areas stay legible.
  return {
    views: { label: labels.views, color: ANALYTICS_CHART_COLORS[14] },
    visitors: { label: labels.visitors, color: ANALYTICS_CHART_COLORS[15] },
    newVisitors: {
      label: labels.newVisitors,
      color: ANALYTICS_CHART_COLORS[16],
    },
    returningVisitors: {
      label: labels.returningVisitors,
      color: ANALYTICS_CHART_COLORS[17],
    },
  };
}

/** Bucket labels are local calendar dates: build a local noon so display never shifts a day. */
function bucketParts(
  bucket: string,
): { date: Date; hour: number | null } | null {
  const match = /^(\d{4}-\d{2}-\d{2})(?: (\d{2}))?$/.exec(bucket);
  if (!match) return null;
  const date = new Date(`${match[1]}T12:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  return { date, hour: match[2] === undefined ? null : Number(match[2]) };
}

export function formatViewsOverTimeBucket(bucket: string): string {
  const parts = bucketParts(bucket);
  if (!parts) return bucket;
  if (parts.hour !== null)
    return `${format(parts.date, "MMM d")}, ${String(parts.hour).padStart(2, "0")}:00`;
  return format(parts.date, "MMM d");
}

export function formatViewsOverTimeTooltip(
  bucket: string,
  granularity: ViewsOverTimeGranularity,
  weekOfLabel: (label: string) => string,
): string {
  const parts = bucketParts(bucket);
  if (!parts) return bucket;
  if (parts.hour !== null) {
    return `${format(parts.date, "PP")}, ${String(parts.hour).padStart(2, "0")}:00`;
  }
  const day = format(parts.date, "PP");
  return granularity === "month" ? weekOfLabel(day) : day;
}

export function placeholderViewRows(
  labels: readonly string[],
): ViewsOverTimePoint[] {
  return labels.map((bucket) => ({
    bucket,
    views: 0,
    visitors: 0,
    newVisitors: 0,
    returningVisitors: 0,
  }));
}

export function hasViewsOverTimeData(
  series: readonly ViewsOverTimePoint[],
): boolean {
  return series.some((point) =>
    VIEWS_OVER_TIME_KEYS.some((key) => point[key] > 0),
  );
}
