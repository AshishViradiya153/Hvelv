import { formatInTimeZone } from "date-fns-tz";

import { rangeInZone } from "@/lib/localization/zonedRange";
import type { DateRange, TimeRangeOption } from "@/lib/utils/dateRange";

export type PeriodBounds = {
  start?: Date | undefined;
  end?: Date | undefined;
};

/** Presets are a rolling window in `timeZone`, recomputed from `now` each call; custom
 * bounds are fixed from the URL, end exclusive. */
export function resolvePeriod(
  timeRange: TimeRangeOption,
  timeZone: string,
  customBounds?: PeriodBounds,
  now: Date = new Date(),
): DateRange {
  if (timeRange === "custom" && customBounds?.start && customBounds.end) {
    return { start: customBounds.start, end: customBounds.end };
  }

  return rangeInZone(timeRange, timeZone, undefined, now);
}

export function resolvePeriodFetch(
  timeRange: TimeRangeOption,
  timeZone: string,
  customStart?: Date,
  customEnd?: Date,
): DateRange {
  return resolvePeriod(
    timeRange,
    timeZone,
    timeRange === "custom" ? { start: customStart, end: customEnd } : undefined,
    new Date(),
  );
}

/** Presets collapse to the zone's end-day so a rolling window still hits the cache;
 * custom uses exact UTC bounds. */
function periodCacheSegment(
  timeRange: TimeRangeOption,
  timeZone: string,
  period: DateRange,
): string {
  if (timeRange === "custom") {
    return `${period.start.toISOString()}|${period.end.toISOString()}`;
  }
  const endDay = formatInTimeZone(period.end, timeZone, "yyyy-MM-dd");
  return `${timeRange}|${timeZone}|${endDay}`;
}

export function buildPeriodCacheKey(
  timeRange: TimeRangeOption,
  timeZone: string,
  customStart?: Date,
  customEnd?: Date,
): string {
  return periodCacheSegment(
    timeRange,
    timeZone,
    resolvePeriodFetch(timeRange, timeZone, customStart, customEnd),
  );
}

export function isInPeriod(
  instant: Date | string | number,
  period: DateRange,
): boolean {
  const t = new Date(instant).getTime();
  if (Number.isNaN(t)) return false;
  return t >= period.start.getTime() && t < period.end.getTime();
}
