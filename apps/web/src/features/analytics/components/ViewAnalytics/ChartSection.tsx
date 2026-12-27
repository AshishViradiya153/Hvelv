"use client";

import { Badge } from "@hvelv/ui/components/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";
import { type ChartConfig } from "@hvelv/ui/components/chart";
import { HighlightBarChart } from "@hvelv/ui/components/highlightBarChart";
import { Spinner } from "@hvelv/ui/components/spinner";

import { PageWiseTimeDropdown } from "@/features/analytics/components/panels/dropdowns/PageWiseTimeDropdown";
import { extractPageNumber } from "@/features/analytics/shared/utils/analytics.ts";
import { formatTime } from "@/lib/utils/text/format";

import { useAnalyticsChartMessages } from "../useAnalyticsChartMessages";
import { canShowPageWiseTimes, type ChartPayload } from "./useChartData";
import type { TooltipFormatter } from "./useTooltip";

export interface ChartSectionProps {
  pageDurationError: unknown;
  pageDurationLoading: boolean;
  chartRows: ChartPayload;
  chartConfig: ChartConfig;
  tooltipFormatter: TooltipFormatter;
  xAxisLabel: string;
}

export function ChartSection({
  pageDurationError,
  pageDurationLoading,
  chartRows,
  chartConfig,
  tooltipFormatter,
  xAxisLabel,
}: ChartSectionProps) {
  const messages = useAnalyticsChartMessages();

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CardTitle>
              {chartRows.versionNumber
                ? messages.versionViewDuration(chartRows.versionNumber)
                : messages.pageViewDuration}
            </CardTitle>
            {pageDurationLoading && (
              <Badge variant="outline" size="small" className="gap-1.5">
                <Spinner className="h-3 w-3" />
                <span className="text-xs">{messages.gettingData}</span>
              </Badge>
            )}
          </div>
          {canShowPageWiseTimes(chartRows.data, chartRows.isPlaceholder) && (
            <PageWiseTimeDropdown pageRecord={chartRows.data} />
          )}
        </div>
      </CardHeader>
      <CardContent>
        {pageDurationError || chartRows.data.length === 0 ? (
          <div className="flex h-[300px] items-center justify-center">
            <span className="text-muted-foreground text-sm">
              {pageDurationError
                ? messages.failedLoadPageViewData
                : messages.noPageViewData}
            </span>
          </div>
        ) : (
          <div className="h-[300px] w-full">
            <HighlightBarChart
              data={chartRows.data}
              config={chartConfig}
              dataKeys={["duration"]}
              xAxisKey="page"
              xAxisLabel={xAxisLabel}
              yAxisLabel={messages.timeMinSec}
              xAxisFormatter={extractPageNumber}
              yAxisFormatter={formatTime}
              yAxisDomain={[0, "auto"]}
              tooltipFormatter={tooltipFormatter}
              isPlaceholder={chartRows.isPlaceholder}
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
