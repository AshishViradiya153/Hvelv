import { fromZonedTime } from "date-fns-tz";

import type { DateRange as PickerDateRange } from "@hvelv/ui/components/calendar";

import {
  dayAsExclusiveEndUtc,
  dayStartUtc,
  isCalendarDay,
} from "@/lib/localization/calendarDay";
import { utcFromPicker } from "@/lib/localization/pickerUtc";
import type { TimeRangeOption } from "@/lib/utils/dateRange";

export type UrlRange = {
  timeRange: TimeRangeOption;
  startDate: string | null;
  endDate: string | null;
};

export function rangeFromUrl(
  preset: TimeRangeOption,
  pickerRange: PickerDateRange | undefined,
  timeZone: string,
): UrlRange {
  if (preset === "custom" && pickerRange?.from) {
    const endDay = pickerRange.to ?? pickerRange.from;
    const iso = utcFromPicker({ from: pickerRange.from, to: endDay }, timeZone);
    if (!iso) {
      return { timeRange: preset, startDate: null, endDate: null };
    }
    return {
      timeRange: "custom",
      startDate: iso.fromIso,
      endDate: iso.toIso,
    };
  }

  return {
    timeRange: preset,
    startDate: null,
    endDate: null,
  };
}

const NAIVE_DATETIME =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?$/;

/** Naive datetime wall fields via regex (host zone/DST kept out of parsing). */
function naiveWallDate(trimmed: string): Date | null {
  const match = NAIVE_DATETIME.exec(trimmed);
  if (!match) return null;
  const [, y, mo, d, h, mi, s, ms] = match;
  const wall = new Date(0);
  wall.setFullYear(Number(y), Number(mo) - 1, Number(d));
  wall.setHours(
    Number(h),
    Number(mi),
    Number(s ?? 0),
    ms ? Number(ms.padEnd(3, "0").slice(0, 3)) : 0,
  );
  if (
    wall.getFullYear() !== Number(y) ||
    wall.getMonth() !== Number(mo) - 1 ||
    wall.getDate() !== Number(d) ||
    wall.getHours() !== Number(h) ||
    wall.getMinutes() !== Number(mi)
  ) {
    return null;
  }
  return wall;
}

/** URL bound: epoch | date-only (end covers the day) | offset ISO | naive in zone.
 *  `strictIso` drops the epoch and `Date`-parser fallbacks so an API bound is
 *  only ever the documented ISO shapes. */
export function parseAnalyticsUrlBound(
  raw: string | null,
  timeZone: string,
  role: "start" | "end",
  opts?: { strictIso?: boolean | undefined },
): Date | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (!opts?.strictIso && /^\d+$/.test(trimmed)) {
    const value = Number(trimmed);
    if (!Number.isFinite(value)) return undefined;
    const epoch = new Date(value < 1e11 ? value * 1000 : value);
    return Number.isNaN(epoch.getTime()) ? undefined : epoch;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    if (!isCalendarDay(trimmed)) return undefined;
    return role === "start"
      ? dayStartUtc(trimmed, timeZone)
      : dayAsExclusiveEndUtc(trimmed, timeZone);
  }
  if (/(?:Z|[+-]\d{2}:?\d{2})$/.test(trimmed)) {
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? undefined : parsed;
  }
  const wall = naiveWallDate(trimmed);
  if (wall) return fromZonedTime(wall, timeZone);
  if (opts?.strictIso) return undefined;
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime())
    ? undefined
    : fromZonedTime(parsed, timeZone);
}
