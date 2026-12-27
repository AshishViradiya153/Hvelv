import {
  addCalendarDays,
  dayStartUtc,
  nextMidnightUtc,
} from "@/lib/localization/calendarDay";
import { zonedDateKey } from "@/lib/localization/tz";
import type { DateRange, TimeRangeOption } from "@/lib/utils/dateRange";

export function nextZonedDayUtc(instant: Date, timeZone: string): Date {
  return nextMidnightUtc(instant, timeZone);
}

const PRESET_DAYS: Record<Exclude<TimeRangeOption, "custom">, number> = {
  "7d": 7,
  "14d": 14,
  "30d": 30,
};

function presetRange(
  option: Exclude<TimeRangeOption, "custom">,
  timeZone: string,
  now: Date = new Date(),
): DateRange {
  const days = PRESET_DAYS[option];
  const todayKey = zonedDateKey(now, timeZone);
  return {
    start: dayStartUtc(addCalendarDays(todayKey, -(days - 1)), timeZone),
    end: dayStartUtc(addCalendarDays(todayKey, 1), timeZone),
  };
}

export function rangeInZone(
  option: TimeRangeOption,
  timeZone: string,
  customRange?: DateRange,
  now: Date = new Date(),
): DateRange {
  if (option === "custom") {
    if (!customRange) {
      return presetRange("7d", timeZone, now);
    }
    return customRange;
  }

  return presetRange(option, timeZone, now);
}
