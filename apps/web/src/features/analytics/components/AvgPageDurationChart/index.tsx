"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";

import { formatDisplayDate } from "@hvelv/shared/lib/format";
import { Badge } from "@hvelv/ui/components/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";
import { HighlightBarChart } from "@hvelv/ui/components/highlightBarChart";
import { Spinner } from "@hvelv/ui/components/spinner";

import { CoreMetrics as CoreMetricsPanel } from "@/components/metrics/CoreMetrics";
import { AnalyticsFilter } from "@/features/analytics/components/panels/AnalyticsFilter";
import { PageWiseTimeDropdown } from "@/features/analytics/components/panels/dropdowns/PageWiseTimeDropdown";
import { VersionBreakdown } from "@/features/analytics/components/VersionBreakdown";
import { shouldShowVersionEmptyState } from "@/features/analytics/components/versions/versionSelection";
import useVersionAnalytics from "@/features/analytics/hooks/query/overview/useVersionAnalytics";
import type { AnalyticsDataroomFilter } from "@/features/analytics/hooks/useAnalyticsDataroomFilter";
import { useChartFilter } from "@/features/analytics/hooks/useChartFilter";
import {
  readBounceInfo,
  type CoreMetrics,
  type PageDuration,
} from "@/features/analytics/shared/utils/analytics.ts";
import {
  useDateFilterTimestamps,
  type DateFilterController,
} from "@/features/content";
import type { DocVersion } from "@/features/content/server";
import { requestErrorMessage } from "@/lib/api/clientErrors";
import type { OrgScope } from "@/lib/query/orgScope";
import { formatTime } from "@/lib/utils/text/format";

import { EmptyState } from "../EmptyState";
import { useAnalyticsChartMessages } from "../useAnalyticsChartMessages";
import {
  ChartVersionButtons,
  VersionEmptyCard,
} from "../versions/ChartVersionButtons";
import type { VersionSelection } from "../versions/useVersionSelection";
import { useChartConfig } from "./useChartConfig";
import { useChartData } from "./useChartData";
import { useMetrics } from "./useMetrics";
import { useTooltipFormatter } from "./useTooltipFormatter";

type AvgPageDurationChartProps = OrgScope & {
  documentId: string;
  versions: DocVersion[];
  documentPageCount: number | null;
  documentContentType?: string | null | undefined;
  documentType?: string | null | undefined;
  since?: number | undefined;
  until?: number | undefined;
  dataroomId?: string | undefined;
  dataroom?: AnalyticsDataroomFilter | undefined;
  groupId?: string | undefined;
  dateFilter?: DateFilterController | undefined;
  cachedCoreMetrics?: CoreMetrics | null | undefined;
  cachedPageDuration?: PageDuration[] | undefined;
  cachedLoading?: boolean | undefined;
  cachedError?: Error | null | undefined;
  excludeInternal?: boolean | undefined;
  onExcludeInternalChange?: ((value: boolean) => void) | undefined;
  versionSelection: VersionSelection;
  timelineSlot?: ReactNode | undefined;
};

export function AvgPageDurationChart({
  organizationSlug,
  organizationId,
  documentId,
  versions,
  documentPageCount,
  documentContentType,
  documentType,
  since,
  until,
  dataroomId,
  dataroom,
  groupId,
  dateFilter,
  cachedCoreMetrics,
  cachedPageDuration,
  cachedLoading,
  cachedError,
  excludeInternal: excludeInternalProp,
  onExcludeInternalChange,
  versionSelection,
  timelineSlot,
}: AvgPageDurationChartProps) {
  const messages = useAnalyticsChartMessages();
  const hasCachedProps =
    cachedLoading !== undefined ||
    cachedCoreMetrics !== undefined ||
    cachedPageDuration !== undefined;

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
  const hasUrlDateFilter = urlDatePeriod.isActive;
  const { isFilterActive, viewerEmails, verifiedOnly } = useChartFilter({
    organizationSlug,
    organizationId,
    documentId,
    since: effectiveSince,
    until: effectiveUntil,
    excludeInternal,
    dataroomId,
    groupId,
  });

  const canUseCachedProps =
    !hasUrlDateFilter &&
    !isFilterActive &&
    !excludeInternal &&
    !dataroom?.selectedId &&
    hasCachedProps &&
    effectiveVersionNumbers !== null &&
    effectiveVersionNumbers.length === 1 &&
    effectiveVersionNumbers[0] === defaultVersionNumber;

  const {
    metrics: hookMetrics,
    pageDuration: hookPageDuration,
    isPending: analyticsIsPending,
    error: analyticsError,
    updatedAt: analyticsUpdatedAt,
  } = useVersionAnalytics({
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
    enabled:
      !canUseCachedProps &&
      effectiveVersionNumbers !== null &&
      effectiveVersionNumbers.length > 0,
  });

  const pageDuration = useMemo(
    () => (canUseCachedProps ? (cachedPageDuration ?? []) : hookPageDuration),
    [canUseCachedProps, cachedPageDuration, hookPageDuration],
  );
  const pageDurationLoading = canUseCachedProps
    ? (cachedLoading ?? false)
    : analyticsIsPending;
  const pageDurationError = canUseCachedProps
    ? (cachedError ?? null)
    : analyticsError;
  const metrics = canUseCachedProps ? (cachedCoreMetrics ?? null) : hookMetrics;
  const metricsLoading = canUseCachedProps
    ? (cachedLoading ?? false)
    : analyticsIsPending;

  const { chartRows, pageDurations, selectedVersions } = useChartData({
    versions,
    effectiveVersionNumbers,
    pageDuration,
    pageDurationLoading,
    pageDurationError,
    documentPageCount,
    documentContentType,
    documentType,
  });

  const { chartColors, chartConfig } = useChartConfig({
    chartRows,
  });

  const { t } = useLingui();

  // Cached numbers are labelled with their age, so a stale panel never reads
  // as a live one.
  const staleSince = useMemo(() => {
    if (!analyticsUpdatedAt) return null;
    const ageMs = Date.now() - analyticsUpdatedAt;
    if (ageMs < 60_000) return null;
    return formatDisplayDate(new Date(analyticsUpdatedAt), { time: true });
  }, [analyticsUpdatedAt]);

  const coreMetricsNote = useMemo(() => {
    const notes: string[] = [];
    if (effectiveVersionNumbers && effectiveVersionNumbers.length > 1) {
      notes.push(t`Core metrics are combined across the selected versions.`);
    }
    if (staleSince) {
      notes.push(
        t`Showing data from ${staleSince}. The latest numbers could not be loaded.`,
      );
    }
    return notes.length > 0 ? notes.join(" ") : undefined;
  }, [effectiveVersionNumbers, staleSince, t]);

  const {
    documentTypeFlags,
    isImage,
    isNotion,
    coreMetrics,
    xAxisLabel,
    xAxisTickFormatter,
  } = useMetrics({
    documentType,
    documentContentType,
    versions,
    selectedVersions,
    metrics,
  });

  const bounce = readBounceInfo(metrics);
  const bouncedViews = bounce?.bouncedViews;
  const bounceNote =
    bouncedViews !== undefined
      ? t`${bouncedViews} visits had no engagement.`
      : null;

  const tooltipFormatter = useTooltipFormatter({
    organizationSlug,
    documentId,
    documentTypeFlags,
    chartRows,
    chartColors,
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
                  ? isNotion || isImage
                    ? messages.versionViewDurationTitle(
                        effectiveVersionNumbers.join(", v"),
                      )
                    : messages.versionListTimePerPageTitle(
                        effectiveVersionNumbers.join(", v"),
                      )
                  : isNotion || isImage
                    ? messages.viewDurationAvgPerVisit
                    : messages.timePerPage}
              </CardTitle>
              {pageDurationLoading && (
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
              {pageDurations.length > 0 && (
                <PageWiseTimeDropdown pageRecord={pageDurations} />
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
        </CardHeader>
        <CardContent className="px-4">
          <div className="h-[300px] w-full min-w-0 overflow-hidden">
            {chartRows.isError ? (
              <EmptyState
                message={requestErrorMessage(
                  pageDurationError,
                  messages.errorLoadingData,
                )}
              />
            ) : (
              <HighlightBarChart
                data={chartRows.data}
                config={chartConfig}
                dataKeys={
                  chartRows.dataKeys.length > 0
                    ? chartRows.dataKeys
                    : ["duration"]
                }
                xAxisKey="page"
                xAxisLabel={xAxisLabel}
                yAxisLabel={messages.timeMinSec}
                xAxisFormatter={xAxisTickFormatter}
                yAxisFormatter={formatTime}
                yAxisDomain={[0, "auto"]}
                tooltipFormatter={tooltipFormatter}
                isPlaceholder={chartRows.isPlaceholder}
                stacked={chartRows.dataKeys.length > 1}
              />
            )}
          </div>
        </CardContent>
      </Card>

      {timelineSlot}

      <CoreMetricsPanel
        className="mt-6"
        metrics={coreMetrics}
        isLoading={metricsLoading}
        note={
          [coreMetricsNote, bounceNote].filter(Boolean).join(" ") || undefined
        }
      />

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
        enabled={
          effectiveVersionNumbers !== null && effectiveVersionNumbers.length > 0
        }
      />
    </div>
  );
}
