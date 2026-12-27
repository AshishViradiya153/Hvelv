import { addCalendarDays, dayStartUtc } from "@/lib/localization/calendarDay";
import { zonedDateKey } from "@/lib/localization/tz";
import { nextZonedDayUtc } from "@/lib/localization/zonedRange";

export type DatePreset =
  | "today"
  | "current_month"
  | "last_month"
  | "last_7_days"
  | "last_14_days"
  | "last_30_days"
  | "last_4_weeks"
  | "all"
  | "custom";

/** Half-open [start, end). */
type DateBounds = {
  start: Date;
  end: Date;
};

type ExportRange = {
  since?: string | undefined;
  until?: string | undefined;
};

export const DATE_PRESETS: DatePreset[] = [
  "today",
  "current_month",
  "last_7_days",
  "last_14_days",
  "last_30_days",
  "last_4_weeks",
  "last_month",
  "all",
  "custom",
];

/** With no table date context, export what the table shows: everything.
 *  A silent rolling week would export a different set than the user sees. */
export const DEFAULT_DATE_PRESET: DatePreset = "all";

export type ExportTableDateInput = {
  fromIso?: string | null | undefined;
  toIso?: string | null | undefined;
};

export type ExportInitialDates = {
  initialPreset: DatePreset;
  /** The exact range the dialog starts from, even when it matched a preset. */
  initialRange: { fromIso: string; toIso: string } | null;
};

function isValidBounds(start: Date, end: Date): boolean {
  return (
    Number.isFinite(start.getTime()) &&
    Number.isFinite(end.getTime()) &&
    start.getTime() < end.getTime()
  );
}

/** Presets ordered by specificity so first-of-month reads as "today", not "current month". */
const MATCHABLE_PRESETS: DatePreset[] = [
  "today",
  "last_7_days",
  "last_14_days",
  "last_30_days",
  "last_4_weeks",
  "last_month",
  "current_month",
];

/** Named preset with exactly these bounds, so a shown 7-day window opens "Last 7 days", not "Custom". */
function presetForBounds(
  start: Date,
  end: Date,
  timezone: string,
  now: Date = new Date(),
): DatePreset | null {
  for (const preset of MATCHABLE_PRESETS) {
    const bounds = presetBounds(preset, timezone, now);
    if (
      bounds &&
      bounds.start.getTime() === start.getTime() &&
      bounds.end.getTime() === end.getTime()
    ) {
      return preset;
    }
  }
  return null;
}

function datesForBounds(
  start: Date,
  end: Date,
  timezone?: string | null,
  now?: Date,
): ExportInitialDates {
  const matched = timezone ? presetForBounds(start, end, timezone, now) : null;
  return {
    initialPreset: matched ?? "custom",
    // Keep the table's exact bounds so the row count can be matched even when
    // the range is presented as a preset.
    initialRange: {
      fromIso: start.toISOString(),
      toIso: end.toISOString(),
    },
  };
}

/** Table date filter → the dialog's initial selection; no filter → default. */
export function initialExportDatesFromTable(
  input?: ExportTableDateInput | null,
  timezone?: string | null,
  now?: Date,
): ExportInitialDates {
  const fromIso = input?.fromIso?.trim() || "";
  const toIso = input?.toIso?.trim() || "";
  if (fromIso && toIso) {
    const start = new Date(fromIso);
    const end = new Date(toIso);
    if (isValidBounds(start, end)) {
      return datesForBounds(start, end, timezone, now);
    }
  }
  return { initialPreset: DEFAULT_DATE_PRESET, initialRange: null };
}

/** Analytics date bounds → the dialog's initial selection; none → default. */
export function initialExportDates(
  start?: Date | null,
  end?: Date | null,
  timezone?: string | null,
  now?: Date,
): ExportInitialDates {
  if (start && end && isValidBounds(start, end)) {
    return datesForBounds(start, end, timezone, now);
  }
  return { initialPreset: DEFAULT_DATE_PRESET, initialRange: null };
}

function dayRange(days: number, timezone: string, now: Date): DateBounds {
  const todayKey = zonedDateKey(now, timezone);
  return {
    start: dayStartUtc(addCalendarDays(todayKey, -(days - 1)), timezone),
    end: nextZonedDayUtc(now, timezone),
  };
}

function firstOfMonthKey(dayKey: string): string {
  return `${dayKey.slice(0, 8)}01`;
}

export function presetBounds(
  preset: DatePreset,
  timezone: string,
  now: Date = new Date(),
): DateBounds | null {
  if (preset === "all" || preset === "custom") return null;

  const todayKey = zonedDateKey(now, timezone);
  const thisMonthKey = firstOfMonthKey(todayKey);

  if (preset === "today") {
    return {
      start: dayStartUtc(todayKey, timezone),
      end: nextZonedDayUtc(now, timezone),
    };
  }

  if (preset === "current_month") {
    return {
      start: dayStartUtc(thisMonthKey, timezone),
      end: nextZonedDayUtc(now, timezone),
    };
  }

  if (preset === "last_7_days") return dayRange(7, timezone, now);
  if (preset === "last_14_days") return dayRange(14, timezone, now);
  if (preset === "last_30_days") return dayRange(30, timezone, now);
  if (preset === "last_4_weeks") return dayRange(28, timezone, now);

  const lastMonthKey = firstOfMonthKey(addCalendarDays(thisMonthKey, -1));
  return {
    start: dayStartUtc(lastMonthKey, timezone),
    end: dayStartUtc(thisMonthKey, timezone),
  };
}

/** e.g. "1 Jul - 19 Jul", in the viewer's locale. */
export function rangeLabel(
  bounds: DateBounds | null,
  timezone: string,
  locale: string = "en-US",
): string | null {
  if (!bounds) return null;
  const last = new Date(bounds.end.getTime() - 1);
  const fmt = (date: Date) =>
    new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "short",
      timeZone: timezone,
    }).format(date);
  const from = fmt(bounds.start);
  const to = fmt(last);
  return from === to ? from : `${from} - ${to}`;
}

export function presetLabels(
  timezone: string,
  locale: string = "en-US",
  now: Date = new Date(),
): Partial<Record<DatePreset, string>> {
  const out: Partial<Record<DatePreset, string>> = {};
  for (const preset of DATE_PRESETS) {
    if (preset === "all" || preset === "custom") continue;
    const label = rangeLabel(
      presetBounds(preset, timezone, now),
      timezone,
      locale,
    );
    if (label) out[preset] = label;
  }
  return out;
}

export function resolveExportRange(
  preset: DatePreset,
  timezone: string,
  custom?: { fromIso: string; toIso: string } | null,
  now: Date = new Date(),
): ExportRange {
  if (preset === "all") return {};

  if (preset === "custom") {
    if (!custom?.fromIso || !custom.toIso) return {};
    return { since: custom.fromIso, until: custom.toIso };
  }

  const bounds = presetBounds(preset, timezone, now);
  if (!bounds) return {};
  return {
    since: bounds.start.toISOString(),
    until: bounds.end.toISOString(),
  };
}
