"use client";

import { useCallback, useState } from "react";

import type { DateRange } from "@hvelv/ui/components/calendar";

import { useDateRange } from "@/features/content";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { utcFromPicker } from "@/lib/localization/pickerUtc";
import type { TimeRangeOption } from "@/lib/utils/dateRange";

export const DEFAULT_SECTION_RANGE: TimeRangeOption = "30d";

export interface AnalyticsRange {
  since?: number | undefined;
  until?: number | undefined;
}

export interface ResolvedAnalyticsRange extends AnalyticsRange {
  inherited: boolean;
}

function finiteOrUndefined(value: number | undefined): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

/** Parent range wins atomically; local range is only a fallback. */
export function resolveInheritedRange(
  parent: AnalyticsRange,
  local: AnalyticsRange,
): ResolvedAnalyticsRange {
  const parentSince = finiteOrUndefined(parent.since);
  const parentUntil = finiteOrUndefined(parent.until);
  if (parentSince !== undefined || parentUntil !== undefined) {
    return { since: parentSince, until: parentUntil, inherited: true };
  }
  return {
    since: finiteOrUndefined(local.since),
    until: finiteOrUndefined(local.until),
    inherited: false,
  };
}

export type LocalRangeState = {
  timeRange: TimeRangeOption;
  customStart?: Date | undefined;
  customEnd?: Date | undefined;
};

function customBoundsFromPicker(
  pickerRange: DateRange | undefined,
  timeZone: string,
): { start: Date; end: Date } | null {
  if (!pickerRange?.from) return null;
  const endDay = pickerRange.to ?? pickerRange.from;
  const iso = utcFromPicker({ from: pickerRange.from, to: endDay }, timeZone);
  if (!iso) return null;
  return { start: new Date(iso.fromIso), end: new Date(iso.toIso) };
}

function applyTimeRangeChange(
  preset: TimeRangeOption,
  pickerRange: DateRange | undefined,
  timeZone: string,
): LocalRangeState {
  if (preset !== "custom") {
    return { timeRange: preset };
  }
  const bounds = customBoundsFromPicker(pickerRange, timeZone);
  if (!bounds) {
    return { timeRange: DEFAULT_SECTION_RANGE };
  }
  return {
    timeRange: "custom",
    customStart: bounds.start,
    customEnd: bounds.end,
  };
}

export function useLocalTimeRange(
  defaultPreset: TimeRangeOption = DEFAULT_SECTION_RANGE,
) {
  const timeZone = useResolvedTimezone();
  const [state, setState] = useState<LocalRangeState>({
    timeRange: defaultPreset,
  });

  const dateRange = useDateRange(
    state.timeRange,
    state.customStart,
    state.customEnd,
  );

  const since = dateRange.from?.getTime();
  const until = dateRange.to?.getTime();

  const setTimeRangeFilter = useCallback(
    (preset: TimeRangeOption, pickerRange?: DateRange) => {
      setState(applyTimeRangeChange(preset, pickerRange, timeZone));
    },
    [timeZone],
  );

  return {
    timeRange: state.timeRange,
    dateRange,
    since,
    until,
    timeZone,
    setTimeRangeFilter,
  };
}
