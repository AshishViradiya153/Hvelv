import { addCalendarDays, dayStartUtc } from "@/lib/localization/calendarDay";
import { zonedDateKey } from "@/lib/localization/tz";
import type { DateRange } from "@/lib/utils/dateRange";

export type PresetId = "today" | "yesterday" | "7d" | "14d" | "30d";

export type TablePreset = {
  id: PresetId;
  label: string;
};

export const PRESET_IDS = [
  "today",
  "yesterday",
  "7d",
  "14d",
  "30d",
] as const satisfies readonly PresetId[];

const CALENDAR_DAY_COUNTS: Record<"7d" | "14d" | "30d", number> = {
  "7d": 7,
  "14d": 14,
  "30d": 30,
};

export function presetBounds(
  preset: PresetId,
  timeZone: string,
  now: Date = new Date(),
): DateRange {
  const todayKey = zonedDateKey(now, timeZone);

  if (preset === "today") {
    return {
      start: dayStartUtc(todayKey, timeZone),
      end: dayStartUtc(addCalendarDays(todayKey, 1), timeZone),
    };
  }

  if (preset === "yesterday") {
    return {
      start: dayStartUtc(addCalendarDays(todayKey, -1), timeZone),
      end: dayStartUtc(todayKey, timeZone),
    };
  }

  const days = CALENDAR_DAY_COUNTS[preset];
  return {
    start: dayStartUtc(addCalendarDays(todayKey, -(days - 1)), timeZone),
    end: dayStartUtc(addCalendarDays(todayKey, 1), timeZone),
  };
}

export function sortPresets(presets: TablePreset[]): TablePreset[] {
  return presets.toSorted((a, b) =>
    a.label.localeCompare(b.label, undefined, { sensitivity: "base" }),
  );
}
