"use client";

import { useCallback } from "react";
import { useQueryState } from "nuqs";

import type { DateRange } from "@hvelv/ui/components/calendar";

import { useDateRange } from "@/features/content";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import {
  parseAnalyticsUrlBound,
  rangeFromUrl,
} from "@/lib/localization/analyticsRangeUrl";
import {
  analyticsEndParser,
  analyticsRangeParser,
  analyticsStartParser,
} from "@/lib/localization/nuqs";
import type { TimeRangeOption } from "@/lib/utils/dateRange";

export function useTimeRange() {
  const timeZone = useResolvedTimezone();
  const [timeRange, setTimeRange] = useQueryState(
    "timeRange",
    analyticsRangeParser,
  );
  const [startDateParam, setStartDate] = useQueryState(
    "startDate",
    analyticsStartParser,
  );
  const [endDateParam, setEndDate] = useQueryState(
    "endDate",
    analyticsEndParser,
  );

  const effectiveTimeRange = timeRange;
  const customStart = parseAnalyticsUrlBound(startDateParam, timeZone, "start");
  const customEnd = parseAnalyticsUrlBound(endDateParam, timeZone, "end");
  const dateRange = useDateRange(effectiveTimeRange, customStart, customEnd);

  const setTimeRangeFilter = useCallback(
    (preset: TimeRangeOption, pickerRange?: DateRange) => {
      const values = rangeFromUrl(preset, pickerRange, timeZone);
      void Promise.all([
        setTimeRange(values.timeRange),
        setStartDate(values.startDate),
        setEndDate(values.endDate),
      ]);
    },
    [setEndDate, setStartDate, setTimeRange, timeZone],
  );

  return {
    timeRange: effectiveTimeRange,
    dateRange,
    setTimeRangeFilter,
  };
}
