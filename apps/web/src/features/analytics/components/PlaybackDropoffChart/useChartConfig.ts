"use client";

import { useMemo } from "react";

import type { ChartConfig } from "@hvelv/ui/components/chart";

import { ANALYTICS_CHART_COLORS } from "@/features/analytics/shared/utils/chartColors.ts";

import { useAnalyticsChartMessages } from "../useAnalyticsChartMessages";
import type { ChartPayload } from "./useChartData";

interface ChartConfigOptions {
  chartRows: ChartPayload;
  effectiveVersionNumbers: number[] | null;
}

export function useChartConfig({
  chartRows,
  effectiveVersionNumbers,
}: ChartConfigOptions) {
  const messages = useAnalyticsChartMessages();

  const chartColors = ANALYTICS_CHART_COLORS;

  const chartConfig = useMemo(() => {
    const config: ChartConfig = {};

    if (chartRows.isPlaceholder) {
      return {
        uniqueViews: {
          label: messages.uniqueViewers,
          color: "var(--muted-foreground)",
        },
        totalViews: {
          label: messages.playbackCount,
          color: "var(--muted-foreground)",
        },
      };
    }

    const measuredSet = new Set(chartRows.measuredVersions);
    effectiveVersionNumbers?.forEach((vn, versionIndex) => {
      const isMeasured = measuredSet.has(vn);

      const uniqueColorIndex = versionIndex * 2;
      const totalColorIndex = versionIndex * 2 + 1;

      const uniqueColor =
        chartColors[uniqueColorIndex % chartColors.length] ||
        chartColors[0] ||
        "var(--muted-foreground)";
      const totalColor =
        chartColors[totalColorIndex % chartColors.length] ||
        chartColors[0] ||
        "var(--muted-foreground)";

      config[`v${vn}_unique_views`] = {
        label: messages.versionMetricLabel(vn, "unique"),
        color: isMeasured ? uniqueColor : "var(--muted-foreground)",
      };
      config[`v${vn}_total_views`] = {
        label: messages.versionMetricLabel(vn, "playback"),
        color: isMeasured ? totalColor : "var(--muted-foreground)",
      };
    });

    return config;
  }, [
    chartRows.isPlaceholder,
    chartRows.measuredVersions,
    effectiveVersionNumbers,
    chartColors,
    messages,
  ]);

  return { chartColors, chartConfig };
}
