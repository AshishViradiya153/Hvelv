"use client";

import { Badge } from "@hvelv/ui/components/badge";
import { CardHeader, CardTitle } from "@hvelv/ui/components/card";
import { Skeleton } from "@hvelv/ui/components/skeleton";
import { Spinner } from "@hvelv/ui/components/spinner";

import {
  SegmentWiseTimeDropdown,
  type SegmentTime,
} from "@/features/analytics/components/panels/dropdowns/SegmentWiseTimeDropdown";

import { useAnalyticsChartMessages } from "../useAnalyticsChartMessages";
import type { ChartStatus } from "./types";

export interface ChartStatsHeaderProps {
  versionNumber: number | null;
  loading: boolean;
  isPlaceholder: boolean;
  chartState: ChartStatus;
  effectiveDocumentLength: number;
  watchedDuration: number;
  formatTime: (seconds: number) => string;
  segments?: SegmentTime[] | undefined;
}

export function ChartStatsHeader({
  versionNumber,
  loading,
  isPlaceholder,
  chartState,
  effectiveDocumentLength,
  watchedDuration,
  formatTime,
  segments,
}: ChartStatsHeaderProps) {
  const messages = useAnalyticsChartMessages();

  return (
    <CardHeader>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CardTitle>
            {versionNumber
              ? messages.versionViewDurationShort(versionNumber)
              : messages.viewDuration}
          </CardTitle>
          {(loading || isPlaceholder) && (
            <Badge variant="outline" size="small" className="gap-1.5">
              <Spinner className="h-3 w-3" />
              <span className="text-xs">
                {chartState === "error"
                  ? messages.errorLoadingData
                  : chartState === "loading"
                    ? messages.gettingData
                    : chartState === "no-data"
                      ? messages.noViewsYet
                      : messages.loading}
              </span>
            </Badge>
          )}
        </div>
        {effectiveDocumentLength > 0 && (
          <div className="text-muted-foreground flex flex-wrap items-center justify-end gap-x-4 gap-y-1 text-sm tabular-nums">
            <span>
              <span className="text-muted-foreground">
                {messages.mediaLength}
              </span>{" "}
              {isPlaceholder ? (
                <Skeleton className="inline-block h-4 w-12 align-middle" />
              ) : (
                <span className="text-foreground">
                  {formatTime(effectiveDocumentLength)}
                </span>
              )}
            </span>
            <span>
              <span className="text-muted-foreground">
                {messages.timeViewed}
              </span>{" "}
              {isPlaceholder ? (
                <Skeleton className="inline-block h-4 w-12 align-middle" />
              ) : (
                <span className="text-foreground">
                  {formatTime(watchedDuration)}
                </span>
              )}
            </span>
            {!isPlaceholder && segments && segments.length > 0 && (
              <SegmentWiseTimeDropdown segments={segments} />
            )}
          </div>
        )}
      </div>
    </CardHeader>
  );
}
