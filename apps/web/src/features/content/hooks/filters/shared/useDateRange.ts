"use client";

import { useMemo } from "react";

import type { DateRange } from "@hvelv/ui/components/calendar";

import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { resolvePeriod } from "@/lib/localization/queryPeriod";
import type { TimeRangeOption } from "@/lib/utils/dateRange";

export function useDateRange(
  timeRange: TimeRangeOption,
  customStart?: Date,
  customEnd?: Date,
): DateRange {
  const timeZone = useResolvedTimezone();

  return useMemo(() => {
    const period = resolvePeriod(
      timeRange,
      timeZone,
      timeRange === "custom" && customStart && customEnd
        ? { start: customStart, end: customEnd }
        : undefined,
    );
    return { from: period.start, to: period.end };
  }, [timeRange, customStart, customEnd, timeZone]);
}
