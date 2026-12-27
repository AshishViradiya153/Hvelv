"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";

import { Badge } from "@hvelv/ui/components/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";
import { DropoffAreaChart } from "@hvelv/ui/components/playbackDropoffChart";
import { Spinner } from "@hvelv/ui/components/spinner";

import { CoreMetrics, type CoreMetric } from "@/components/metrics/CoreMetrics";
import { AnalyticsFilter } from "@/features/analytics/components/panels/AnalyticsFilter";
import { TimeWiseViewersDropdown } from "@/features/analytics/components/panels/dropdowns/TimeWiseViewersDropdown";
import { VersionBreakdown } from "@/features/analytics/components/VersionBreakdown";
import { shouldShowVersionEmptyState } from "@/features/analytics/components/versions/versionSelection";
import useCoreMetrics from "@/features/analytics/hooks/query/overview/useCoreMetrics";
import usePlaybackDropoff from "@/features/analytics/hooks/query/visits/usePlaybackDropoff";
import type { AnalyticsDataroomFilter } from "@/features/analytics/hooks/useAnalyticsDataroomFilter";
import { useChartFilter } from "@/features/analytics/hooks/useChartFilter";
import { readNumericValue } from "@/features/analytics/shared/playback/playbackDropoff";
import {
  formatDurationSeconds,
  readBounceInfo,
} from "@/features/analytics/shared/utils/analytics.ts";
import {
  useDateFilterTimestamps,
  type DateFilterController,
} from "@/features/content";
import type { DocVersion } from "@/features/content/server";
import { requestErrorMessage } from "@/lib/api/clientErrors";
import type { OrgScope } from "@/lib/query/orgScope";

import { EmptyState } from "../EmptyState";
import { useAnalyticsChartMessages } from "../useAnalyticsChartMessages";
import {
  ChartVersionButtons,
  VersionEmptyCard,
} from "../versions/ChartVersionButtons";
import type { VersionSelection } from "../versions/useVersionSelection";
import { formatPlaybackMetricValues } from "./coreMetricValues";
import { DropoffLegend } from "./DropoffLegend";
import { useChartConfig } from "./useChartConfig";
import { resolveBucketSize, useChartData } from "./useChartData";
import { useTooltip } from "./useTooltip";

type PlaybackDropoffChartProps = OrgScope & {
  documentId: string;
  versions: DocVersion[];
  documentLength: number | null;
  since?: number | undefined;
  until?: number | undefined;
  dataroomId?: string | undefined;
  dataroom?: AnalyticsDataroomFilter | undefined;
  groupId?: string | undefined;
  dateFilter?: DateFilterController | undefined;
  excludeInternal?: boolean | undefined;
  onExcludeInternalChange?: ((value: boolean) => void) | undefined;
  versionSelection: VersionSelection;
  timelineSlot?: ReactNode | undefined;
};

export function PlaybackDropoffChart({
  organizationSlug,
  organizationId,
  documentId,
  versions,
  documentLength,
  since,
  until,
  dataroomId,
  dataroom,
  groupId,
  dateFilter,
  excludeInternal: excludeInternalProp,
  onExcludeInternalChange,
  versionSelection,
  timelineSlot,
}: PlaybackDropoffChartProps) {
  const messages = useAnalyticsChartMessages();
  const { t } = useLingui();
  const validDocumentLength = useMemo(() => {
    if (documentLength == null) return null;
    const num = Number(documentLength);
    return isNaN(num) || num <= 0 || !isFinite(num) ? null : num;
  }, [documentLength]);

  const {
    defaultVersionNumber,
    hasUserInteracted,
    effectiveVersionNumbers,
    sortedVersions,
    userSelectedVersionsSet,
    handleVersionSelect,
  } = versionSelection;

  const [localExcludeInternal, setLocalExcludeInternal] = useState(false);
  const excludeInternal = excludeInternalProp ?? localExcludeInternal;
  const setExcludeInternal = onExcludeInternalChange ?? setLocalExcludeInternal;

  const urlDatePeriod = useDateFilterTimestamps("documentAnalytics");

  const showAnalyticsDateFilter = since === undefined && until === undefined;

  const effectiveSince = since ?? urlDatePeriod.since;
  const effectiveUntil = until ?? urlDatePeriod.until;

  const { viewerEmails, verifiedOnly } = useChartFilter({
    organizationSlug,
    organizationId,
    documentId,
    since: effectiveSince,
    until: effectiveUntil,
    excludeInternal,
    dataroomId,
    groupId,
  });

  const chartsEnabled =
    effectiveVersionNumbers !== null && effectiveVersionNumbers.length > 0;

  const dropoffBucketSize = useMemo(
    () => resolveBucketSize(validDocumentLength),
    [validDocumentLength],
  );

  const {
    dropoff,
    isPending: dropoffIsPending,
    error: dropoffError,
  } = usePlaybackDropoff({
    organizationSlug,
    organizationId,
    documentId,
    versionNumber: null,
    versionNumbers: effectiveVersionNumbers,
    since: effectiveSince,
    until: effectiveUntil,
    excludeInternal,
    viewerEmails,
    verifiedOnly,
    dataroomId,
    groupId,
    enabled: chartsEnabled,
    bucketSize: dropoffBucketSize,
  });

  const {
    metrics,
    error: metricsError,
    isPending: metricsIsPending,
  } = useCoreMetrics({
    organizationSlug,
    organizationId,
    documentId,
    versionNumber: effectiveVersionNumbers?.[0] ?? null,
    versionNumbers: effectiveVersionNumbers,
    since: effectiveSince,
    until: effectiveUntil,
    excludeInternal,
    viewerEmails,
    verifiedOnly,
    dataroomId,
    groupId,
    enabled: chartsEnabled,
  });

  const formattedMetrics = useMemo(
    () => formatPlaybackMetricValues(metrics, formatDurationSeconds),
    [metrics],
  );

  const coreMetricsNote = useMemo(() => {
    const notes: string[] = [];
    if (effectiveVersionNumbers && effectiveVersionNumbers.length > 1) {
      notes.push(t`Core metrics are combined across the selected versions.`);
    }
    const bouncedViews = readBounceInfo(metrics)?.bouncedViews;
    if (bouncedViews !== undefined) {
      notes.push(t`${bouncedViews} visits had no engagement.`);
    }
    return notes.length > 0 ? notes.join(" ") : undefined;
  }, [effectiveVersionNumbers, metrics, t]);

  const coreMetrics = useMemo<CoreMetric[]>(
    () => [
      {
        kind: "views",
        label: messages.viewsVisits,
        value: formattedMetrics.views ?? "—",
        tooltip: messages.totalViewsHint,
      },
      {
        kind: "completion",
        label: messages.avgViewedPct,
        value: formattedMetrics.completion ?? "—",
        tooltip: messages.avgCompletionMediaHint,
      },
      {
        kind: "duration",
        label: messages.totalAverageViewDuration,
        value: formattedMetrics.avgDuration ?? "—",
        tooltip: messages.avgDurationMediaHint,
      },
      {
        kind: "totalTime",
        label: messages.viewTime,
        value: formattedMetrics.totalTime ?? "—",
        tooltip: messages.totalViewTimeMediaHint,
      },
    ],
    [messages, formattedMetrics],
  );

  const { chartRows } = useChartData({
    versions,
    effectiveVersionNumbers,
    dropoff,
    dropoffIsPending,
    dropoffError,
    validDocumentLength,
    bucketSize: dropoffBucketSize,
  });

  const { chartConfig } = useChartConfig({
    chartRows,
    effectiveVersionNumbers,
  });

  const { tooltipFormatter, formatTooltipTime } = useTooltip({
    chartRows,
    chartConfig,
  });

  if (shouldShowVersionEmptyState(hasUserInteracted, effectiveVersionNumbers)) {
    return (
      <VersionEmptyCard
        title={messages.selectVersion}
        message={messages.chooseVersionAbove}
        versions={sortedVersions}
        selectedVersionNumbers={userSelectedVersionsSet}
        hasUserInteracted={hasUserInteracted}
        defaultVersionNumber={defaultVersionNumber}
        onSelect={handleVersionSelect}
        timelineSlot={timelineSlot}
      />
    );
  }

  return (
    <div className="space-y-3">
      <Card className="bg-background gap-3 py-4">
        <CardHeader className="px-4">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <div className="flex min-w-0 items-center gap-2">
              <CardTitle>
                {effectiveVersionNumbers && effectiveVersionNumbers.length > 0
                  ? messages.versionDropoffTitle(
                      effectiveVersionNumbers.join(", v"),
                    )
                  : messages.playbackDropoffGraph}
              </CardTitle>
              {(dropoffIsPending || effectiveVersionNumbers === null) && (
                <Badge
                  variant="outline"
                  size="small"
                  className="shrink-0 gap-1.5"
                >
                  <Spinner className="h-3 w-3" />
                  <span className="text-xs">{messages.gettingData}</span>
                </Badge>
              )}
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {chartRows.data.length > 0 &&
                !chartRows.isPlaceholder &&
                effectiveVersionNumbers &&
                effectiveVersionNumbers.length === 1 && (
                  <TimeWiseViewersDropdown
                    bucketSize={chartRows.bucketSize}
                    rows={(() => {
                      const [vn] = effectiveVersionNumbers;
                      if (vn === undefined) return [];
                      const uniqueKey = `v${vn}_unique_views`;
                      const totalKey = `v${vn}_total_views`;
                      const rows = [];
                      for (const item of chartRows.data) {
                        const uniqueCount = readNumericValue(item[uniqueKey]);
                        const replayCount = readNumericValue(item[totalKey]);
                        if (uniqueCount > 0 || replayCount > 0) {
                          rows.push({
                            time: readNumericValue(item["time"]),
                            uniqueViews: uniqueCount,
                            totalViews: uniqueCount + replayCount,
                          });
                        }
                      }
                      return rows;
                    })()}
                  />
                )}
              {sortedVersions.length > 0 && (
                <ChartVersionButtons
                  versions={sortedVersions}
                  selectedVersionNumbers={userSelectedVersionsSet}
                  hasUserInteracted={hasUserInteracted}
                  defaultVersionNumber={defaultVersionNumber}
                  onSelect={handleVersionSelect}
                />
              )}
              <AnalyticsFilter
                organizationSlug={organizationSlug}
                organizationId={organizationId}
                documentId={documentId}
                excludeInternal={excludeInternal}
                onExcludeInternalChange={setExcludeInternal}
                showRangeFilters={showAnalyticsDateFilter}
                dataroomId={dataroomId}
                dataroom={dataroom}
                groupId={groupId}
                dateFilter={dateFilter}
              />
            </div>
          </div>
          {!chartRows.isPlaceholder &&
            effectiveVersionNumbers &&
            effectiveVersionNumbers.length > 0 && (
              <DropoffLegend
                chartConfig={chartConfig}
                versionNumbers={effectiveVersionNumbers}
              />
            )}
        </CardHeader>
        <CardContent className="px-4">
          <div className="h-[300px] w-full min-w-0 overflow-hidden">
            {dropoffError ? (
              <EmptyState
                message={requestErrorMessage(
                  dropoffError,
                  messages.errorLoadingData,
                )}
              />
            ) : chartRows.isPlaceholder &&
              chartRows.isEmpty &&
              !dropoffIsPending ? (
              <EmptyState message={messages.noViews} />
            ) : (
              <DropoffAreaChart
                data={chartRows.data}
                config={chartConfig}
                dataKeys={
                  chartRows.dataKeys.length > 0
                    ? chartRows.dataKeys
                    : ["uniqueViews", "totalViews"]
                }
                xAxisKey="time"
                xAxisLabel={messages.timeAxis}
                yAxisLabel={messages.viewersCount}
                xAxisFormatter={formatTooltipTime}
                yAxisFormatter={(value: number) => Math.floor(value).toString()}
                yAxisDomain={[0, chartRows.yMax + 1]}
                tooltipLabelFormatter={(label: string | number | undefined) => {
                  return formatTooltipTime(label);
                }}
                tooltipFormatter={tooltipFormatter}
                margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                isPlaceholder={chartRows.isPlaceholder}
              />
            )}
          </div>
        </CardContent>
      </Card>

      {timelineSlot}

      {metricsError ? (
        <div
          role="alert"
          className="text-muted-foreground flex items-center justify-center py-8 text-sm"
        >
          {messages.errorLoadingData}
        </div>
      ) : (
        <CoreMetrics
          className="mt-6"
          metrics={coreMetrics}
          isLoading={metricsIsPending || !chartsEnabled}
          note={coreMetricsNote}
        />
      )}

      <VersionBreakdown
        className="mt-6"
        organizationSlug={organizationSlug}
        organizationId={organizationId}
        documentId={documentId}
        versionNumbers={effectiveVersionNumbers}
        since={effectiveSince}
        until={effectiveUntil}
        excludeInternal={excludeInternal}
        viewerEmails={viewerEmails}
        verifiedOnly={verifiedOnly}
        dataroomId={dataroomId}
        groupId={groupId}
        enabled={chartsEnabled}
      />
    </div>
  );
}
