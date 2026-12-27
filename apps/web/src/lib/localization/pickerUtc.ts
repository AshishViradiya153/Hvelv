import type { DateRange as PickerDateRange } from "@hvelv/ui/components/calendar";

import { defined } from "@/lib/defined";

import { nextMidnightUtc } from "./calendarDay";
import { pickerUtcBounds, zonedToPicker } from "./pickerShift";

export function utcToPicker(
  fromUtc: Date,
  toExclusiveUtc: Date,
  timeZone: string,
): PickerDateRange {
  return zonedToPicker(fromUtc, toExclusiveUtc, timeZone);
}

export function formatRangeLabel(
  fromUtc: Date,
  toExclusiveUtc: Date,
  timeZone: string,
  locale: string,
): string {
  const lastInclusiveInstant = new Date(toExclusiveUtc.getTime() - 1);
  // Intl owns both the date order and the range separator, so the label
  // follows the active Lingui locale instead of an English template.
  const formatter = new Intl.DateTimeFormat(locale, {
    timeZone,
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  // formatRange throws on a reversed range; a bad URL bound must not 500.
  return fromUtc.getTime() <= lastInclusiveInstant.getTime()
    ? formatter.formatRange(fromUtc, lastInclusiveInstant)
    : formatter.format(fromUtc);
}

export function pickerFromUtc(
  fromIso: string | null | undefined,
  toIso: string | null | undefined,
  timeZone: string,
): PickerDateRange | undefined {
  const fromUtc = fromIso ? new Date(fromIso) : undefined;
  if (fromUtc && Number.isNaN(fromUtc.getTime())) return undefined;
  const toUtc = toIso ? new Date(toIso) : undefined;
  if (toUtc && Number.isNaN(toUtc.getTime())) return undefined;
  if (!fromUtc && !toUtc) return undefined;

  // End-only filter: open on the last day the exclusive end covers, so the
  // picker reflects (and can re-apply) the bound instead of ignoring it.
  const startUtc = fromUtc ?? new Date(defined(toUtc).getTime() - 1);
  // Missing end = that day only (next zoned midnight).
  const toExclusiveUtc = toUtc ?? nextMidnightUtc(startUtc, timeZone);
  if (toExclusiveUtc.getTime() <= startUtc.getTime()) return undefined;

  return utcToPicker(startUtc, toExclusiveUtc, timeZone);
}

export function utcFromPicker(
  range: PickerDateRange,
  timeZone: string,
): { fromIso: string; toIso: string } | null {
  if (!range.from) return null;

  const endDay = range.to ?? range.from;
  const { fromUtc, toExclusiveUtc } = pickerUtcBounds(
    range.from,
    endDay,
    timeZone,
  );

  return {
    fromIso: fromUtc.toISOString(),
    toIso: toExclusiveUtc.toISOString(),
  };
}
