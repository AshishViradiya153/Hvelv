"use client";

import { useMemo } from "react";

import { formatDisplayDate } from "@hvelv/shared/lib/format";

import type { ChartRowDisplay } from "@/features/analytics/components/VideoAudioViewChart/types";

export function usePlaceholderChartData(
  documentLength: number | null,
): ChartRowDisplay[] {
  return useMemo(() => {
    // Placeholder geometry divides by this length: 0/NaN is not a scale.
    const defaultLength =
      documentLength != null &&
      Number.isFinite(documentLength) &&
      documentLength > 0
        ? documentLength
        : 100;
    const segmentCount = 3;
    const now = Date.now();

    return Array.from({ length: segmentCount }, (_, index): ChartRowDisplay => {
      const progress = index / (segmentCount - 1 || 1);
      const startTime = Math.round(defaultLength * progress * 0.6);
      const endTime = Math.round(startTime + defaultLength * 0.1);

      return {
        row: index + 1,
        startTime,
        endTime,
        duration: endTime - startTime,
        timestamp: now - (segmentCount - index) * 60000,
        timestampFormatted: formatDisplayDate(
          now - (segmentCount - index) * 60000,
          // Matches the old no-preferences branch (UTC en-US labels).
          { time: true, seconds: true, hour2Digit: true, timeZone: "UTC" },
        ),
        isZeroDuration: false,
        _isPlaceholder: true,
        segments: [{ startTime, endTime }],
      };
    });
  }, [documentLength]);
}
