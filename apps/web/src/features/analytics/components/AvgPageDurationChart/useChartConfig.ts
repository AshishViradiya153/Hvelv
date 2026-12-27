"use client";

import { useMemo } from "react";

import { ANALYTICS_CHART_COLORS } from "@/features/analytics/shared/utils/chartColors.ts";

import { useAnalyticsChartMessages } from "../useAnalyticsChartMessages";
import type { ChartPayload } from "./useChartData";

interface ChartConfigOptions {
  chartRows: ChartPayload;
}

export function useChartConfig({ chartRows }: ChartConfigOptions) {
  const messages = useAnalyticsChartMessages();

  const chartColors = ANALYTICS_CHART_COLORS;

  const chartConfig = useMemo(() => {
    if (chartRows.isPlaceholder) {
      return {
        duration: {
          label: messages.duration,
          color: "var(--muted-foreground)",
        },
      };
    }

    const config: Record<string, { label: string; color: string }> = {};
    if (chartRows.dataKeys.length > 0) {
      const measuredSet = new Set(chartRows.measuredVersions);
      chartRows.dataKeys.forEach((versionKey, index) => {
        const color = chartColors[index % chartColors.length];
        if (color) {
          const versionNumber = versionKey.replace("v", "");
          const isMeasured = measuredSet.has(parseInt(versionNumber, 10));
          config[versionKey] = {
            label: `v${versionNumber}`,
            color: isMeasured ? color : "var(--muted-foreground)",
          };
        }
      });
    } else {
      const color = chartColors[0];
      if (color) {
        config["duration"] = {
          label: messages.duration,
          color,
        };
      }
    }

    return config;
  }, [
    chartRows.isPlaceholder,
    chartRows.dataKeys,
    chartRows.measuredVersions,
    chartColors,
    messages.duration,
  ]);

  return { chartColors, chartConfig };
}
