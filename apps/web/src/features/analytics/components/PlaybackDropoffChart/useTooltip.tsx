"use client";

import { useCallback } from "react";

import type { ChartConfig, Payload } from "@hvelv/ui/components/chart";

import {
  computeDropoffTooltipValue,
  readNumericValue,
} from "@/features/analytics/shared/playback/playbackDropoff";
import { parseDurationToSeconds } from "@/features/analytics/shared/utils/analytics.ts";
import { formatTime } from "@/lib/utils/text/format";

import { useAnalyticsChartMessages } from "../useAnalyticsChartMessages";
import type { ChartPayload } from "./useChartData";

interface TooltipOptions {
  chartRows: ChartPayload;
  chartConfig: ChartConfig;
}

function asValues(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : undefined;
}

export function useTooltip({ chartRows, chartConfig }: TooltipOptions) {
  const messages = useAnalyticsChartMessages();

  const formatTooltipTime = useCallback(
    (value: string | number | undefined) => {
      if (value === undefined) return "0:00";
      const seconds = parseDurationToSeconds(value);
      return formatTime(seconds);
    },
    [],
  );

  const tooltipFormatter = useCallback(
    (
      value: number | string,
      name: string,
      item: Payload<number | string, string>,

      _index: number,

      _payload: ReadonlyArray<Payload<number | string, string>>,
    ) => {
      const payload = asValues(item.payload);
      const time = payload?.["time"];
      const timeFormatted = formatTooltipTime(
        typeof time === "string" || typeof time === "number" ? time : undefined,
      );

      if (chartRows.isPlaceholder) {
        return (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-4">
              <span className="text-foreground text-sm font-medium">
                {timeFormatted}
              </span>
              <span className="text-muted-foreground text-xs">
                {chartRows.showSelectMessage
                  ? messages.selectVersion
                  : chartRows.isEmpty
                    ? messages.noData
                    : messages.loading}
              </span>
            </div>
            <span className="text-muted-foreground text-xs">
              {chartRows.showSelectMessage
                ? messages.chooseVersionAbove
                : chartRows.isEmpty
                  ? messages.noViewsForVersion
                  : messages.loadedHint}
            </span>
          </div>
        );
      }

      const dataKey =
        name || (typeof item.dataKey === "string" ? item.dataKey : "");
      const firstPoint = asValues(chartRows.data[0]);
      const tooltipValue = computeDropoffTooltipValue({
        dataKey,
        value,
        payload,
        firstPoint,
      });
      const versionNumber = tooltipValue?.versionNumber ?? null;
      const metricType = tooltipValue?.metricType ?? null;
      const numericCount = tooltipValue?.count ?? readNumericValue(value);
      const retentionPct = tooltipValue?.retentionPct ?? 0;

      const isMeasured =
        versionNumber !== null &&
        chartRows.measuredVersions.includes(versionNumber);

      const isUniqueViews = metricType === "unique_views";
      const label =
        versionNumber !== null
          ? messages.versionMetricLabel(
              versionNumber,
              isUniqueViews ? "unique" : "playback",
            )
          : isUniqueViews
            ? messages.uniqueViewers
            : messages.playbackCount;

      const itemConfig = chartConfig[dataKey];
      const color = itemConfig?.color || "var(--muted-foreground)";

      if (!isMeasured) {
        return (
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span
                className="border-border size-2.5 shrink-0 rounded-sm border"
                style={{ backgroundColor: color }}
              />
              <span className="text-foreground text-sm font-medium">
                {label}
              </span>
            </div>
            <span className="text-muted-foreground text-xs">
              {messages.noViews}
            </span>
          </div>
        );
      }

      return (
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span
              className="border-border size-2.5 shrink-0 rounded-sm border"
              style={{ backgroundColor: color }}
            />
            <span className="text-foreground text-sm font-medium">{label}</span>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-foreground font-mono text-sm font-medium tabular-nums">
              {numericCount.toLocaleString()}
            </span>
            <span className="text-muted-foreground font-mono text-xs tabular-nums">
              {retentionPct}%
            </span>
          </div>
        </div>
      );
    },
    [chartRows, formatTooltipTime, chartConfig, messages],
  );

  return { tooltipFormatter, formatTooltipTime };
}
