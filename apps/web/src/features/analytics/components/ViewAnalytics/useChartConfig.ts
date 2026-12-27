"use client";

import { useMemo } from "react";

import type { ChartConfig } from "@hvelv/ui/components/chart";

import { useAnalyticsChartMessages } from "../useAnalyticsChartMessages";
import type { ChartPayload } from "./useChartData";

export function useChartConfig(chartRows: ChartPayload): ChartConfig {
  const messages = useAnalyticsChartMessages();

  return useMemo<ChartConfig>(() => {
    if (chartRows.isPlaceholder) {
      return {
        duration: {
          label: messages.duration,
          color: "var(--muted-foreground)",
        },
      };
    }
    return {
      duration: {
        label: messages.duration,
        color: "var(--primary)",
      },
    };
  }, [chartRows.isPlaceholder, messages.duration]);
}
