"use client";

import { useMemo } from "react";
import { useQueryState } from "nuqs";

import { Badge } from "@hvelv/ui/components/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";
import { AreaChartComponent } from "@hvelv/ui/components/dottedPatternChart";
import { Spinner } from "@hvelv/ui/components/spinner";
import { Tabs, TabsList, TabsTrigger } from "@hvelv/ui/components/tabs";

import { AnalyticsFilter } from "@/features/analytics/components/panels/AnalyticsFilter";
import { useAnalyticsChartMessages } from "@/features/analytics/components/useAnalyticsChartMessages";
import { ChartVersionButtons } from "@/features/analytics/components/versions/ChartVersionButtons";
import type { VersionSelection } from "@/features/analytics/components/versions/useVersionSelection";
import useViewsOverTime from "@/features/analytics/hooks/query/insights/useViewsOverTime";
import type { AnalyticsDataroomFilter } from "@/features/analytics/hooks/useAnalyticsDataroomFilter";
import { useChartFilter } from "@/features/analytics/hooks/useChartFilter";
import type { ViewerFilter } from "@/features/analytics/hooks/useViewerFilter";
import {
  VIEW_GRANULARITIES,
  type ViewsOverTimeGranularity,
  type ViewsOverTimePoint,
} from "@/features/analytics/shared/insights/viewsOverTime";
import {
  defaultViewsOverTimeRange,
  hasTooManyBuckets,
  resolveViewsGranularity,
  viewsOverTimeBucketSequence,
} from "@/features/analytics/shared/insights/viewsOverTimeBuckets";
import {
  dateFilterTimestamps,
  type DateFilterController,
  type VerifiedFilter,
} from "@/features/content";
import type { DocVersion } from "@/features/content/server";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { requestErrorMessage } from "@/lib/api/clientErrors";
import { viewsGranularityParser } from "@/lib/localization/nuqs";
import type { OrgScope } from "@/lib/query/orgScope";

import {
  formatViewsOverTimeBucket,
  formatViewsOverTimeTooltip,
  hasViewsOverTimeData,
  placeholderViewRows,
  VIEWS_OVER_TIME_KEYS,
  viewsOverTimeChartConfig,
} from "./chartModel";

type ViewsOverTimeChartProps = OrgScope & {
  documentId: string;
  versions: DocVersion[];
  dataroomId?: string | undefined;
  dataroom?: AnalyticsDataroomFilter | undefined;
  groupId?: string | undefined;
  dateFilter: DateFilterController;
  verified?: VerifiedFilter | undefined;
  viewer?: ViewerFilter | undefined;
  excludeInternal: boolean;
  onExcludeInternalChange: (value: boolean) => void;
  versionSelection: VersionSelection;
};

export function ViewsOverTimeChart({
  organizationSlug,
  organizationId,
  documentId,
  versions,
  dataroomId,
  dataroom,
  groupId,
  dateFilter,
  verified,
  viewer,
  excludeInternal,
  onExcludeInternalChange,
  versionSelection,
}: ViewsOverTimeChartProps) {
  const messages = useAnalyticsChartMessages();
  const timeZone = useResolvedTimezone();
  const [requestedGranularity, setGranularity] = useQueryState(
    "granularity",
    viewsGranularityParser,
  );
  const {
    defaultVersionNumber,
    hasUserInteracted,
    effectiveVersionNumbers,
    sortedVersions,
    userSelectedVersionsSet,
    handleVersionSelect,
  } = versionSelection;

  const period = dateFilterTimestamps({
    fromIso: dateFilter.fromIso,
    toIso: dateFilter.toIso,
  });
  const defaultRange = useMemo(
    () => defaultViewsOverTimeRange(requestedGranularity, timeZone),
    [requestedGranularity, timeZone],
  );
  const since = period?.since ?? defaultRange.start.getTime();
  const until = period?.until ?? defaultRange.end.getTime();

  const { viewerEmails, verifiedOnly } = useChartFilter({
    organizationSlug,
    organizationId,
    documentId,
    since,
    until,
    excludeInternal,
    dataroomId,
    groupId,
    verified,
    viewer,
  });

  const primaryVersion = useMemo(
    () =>
      versions.find((version) => version.isPrimary)?.versionNumber ??
      versions[0]?.versionNumber ??
      1,
    [versions],
  );
  const canFetch =
    effectiveVersionNumbers !== null && effectiveVersionNumbers.length > 0;

  const granularity = useMemo(
    () =>
      resolveViewsGranularity(
        requestedGranularity,
        new Date(since),
        new Date(until),
        timeZone,
      ),
    [requestedGranularity, since, until, timeZone],
  );

  const { series, isFetching, error } = useViewsOverTime({
    organizationSlug,
    organizationId,
    documentId,
    versionNumber: effectiveVersionNumbers?.[0] ?? primaryVersion,
    versionNumbers: effectiveVersionNumbers ?? undefined,
    since,
    until,
    excludeInternal,
    viewerEmails,
    verifiedOnly,
    dataroomId,
    groupId,
    granularity,
    enabled: canFetch,
  });

  const rows = useMemo(() => series?.series ?? [], [series]);
  const hasData = hasViewsOverTimeData(rows);

  // The chart stays mounted: a muted zero baseline is shown while data loads,
  // when nothing matches, or before a version is selected.
  const placeholderLabels = useMemo(
    () =>
      viewsOverTimeBucketSequence(
        new Date(since),
        new Date(until),
        granularity,
        timeZone,
        32,
      ),
    [since, until, granularity, timeZone],
  );
  const displayRows = useMemo<ViewsOverTimePoint[]>(
    () => (hasData ? rows : placeholderViewRows(placeholderLabels)),
    [hasData, rows, placeholderLabels],
  );
  const isMuted = isFetching || !hasData;

  const config = useMemo(
    () =>
      viewsOverTimeChartConfig({
        views: messages.views,
        visitors: messages.visitors,
        newVisitors: messages.newVisitors,
        returningVisitors: messages.returningVisitors,
      }),
    [messages],
  );
  const data = useMemo(
    () => displayRows.map((point) => ({ ...point })),
    [displayRows],
  );

  const xAxisFormatter = useMemo(
    () => (value: number | string | undefined) =>
      formatViewsOverTimeBucket(String(value)),
    [],
  );
  const tooltipLabelFormatter = useMemo(
    () => (label: string | number | undefined) =>
      formatViewsOverTimeTooltip(String(label), granularity, messages.weekOf),
    [granularity, messages],
  );
  const yAxisFormatter = useMemo(
    () => (value: number) => value.toLocaleString(),
    [],
  );

  return (
    <Card
      aria-labelledby="views-over-time-title"
      className="bg-background gap-3 py-4"
    >
      <CardHeader className="px-4">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex min-w-0 items-center gap-2">
            <CardTitle id="views-over-time-title">
              {messages.viewsOverTime}
            </CardTitle>
            {isFetching ? (
              <Badge
                variant="outline"
                size="small"
                className="shrink-0 gap-1.5"
              >
                <Spinner className="h-3 w-3" />
                <span className="text-xs">{messages.gettingData}</span>
              </Badge>
            ) : null}
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {sortedVersions.length > 0 ? (
              <ChartVersionButtons
                versions={sortedVersions}
                selectedVersionNumbers={userSelectedVersionsSet}
                hasUserInteracted={hasUserInteracted}
                defaultVersionNumber={defaultVersionNumber}
                onSelect={handleVersionSelect}
              />
            ) : null}
            <Tabs
              value={granularity}
              onValueChange={(value) => {
                if (
                  VIEW_GRANULARITIES.includes(value as ViewsOverTimeGranularity)
                ) {
                  void setGranularity(value as ViewsOverTimeGranularity);
                }
              }}
            >
              <TabsList aria-label={messages.granularity}>
                {VIEW_GRANULARITIES.map((value) => (
                  <TabsTrigger
                    key={value}
                    value={value}
                    disabled={hasTooManyBuckets(
                      value,
                      new Date(since),
                      new Date(until),
                      timeZone,
                    )}
                  >
                    {
                      messages[
                        value === "day"
                          ? "day"
                          : value === "week"
                            ? "week"
                            : "month"
                      ]
                    }
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <AnalyticsFilter
              organizationSlug={organizationSlug}
              organizationId={organizationId}
              documentId={documentId}
              excludeInternal={excludeInternal}
              onExcludeInternalChange={onExcludeInternalChange}
              showRangeFilters
              allowVerified={Boolean(dataroomId)}
              dataroomId={dataroomId}
              dataroom={dataroom}
              groupId={groupId}
              dateFilter={dateFilter}
              verified={verified}
              viewer={viewer}
            />
          </div>
        </div>
      </CardHeader>
      <CardContent className="px-4">
        <div className="bg-background h-[300px] w-full min-w-0 overflow-hidden rounded-md">
          <AreaChartComponent
            data={data}
            config={config}
            dataKeys={[...VIEWS_OVER_TIME_KEYS]}
            xAxisKey="bucket"
            xAxisFormatter={xAxisFormatter}
            xAxisLabel={messages.timeAxis}
            yAxisLabel={messages.viewsVisits}
            tooltipLabelFormatter={tooltipLabelFormatter}
            tooltipClassName="min-w-0 max-w-[calc(100vw-3rem)] sm:min-w-64"
            ariaLabel={messages.viewsOverTime}
            yAxisFormatter={yAxisFormatter}
            yAxisDomain={isMuted ? [0, 1] : [0, "auto"]}
            allowDecimals={false}
            fillOpacity={0.15}
            interpolationType="monotone"
            isPlaceholder={isMuted}
          />
        </div>
        {error ? (
          <p role="alert" className="text-destructive mt-2 text-xs">
            {requestErrorMessage(error, messages.errorLoadingData)}
          </p>
        ) : null}
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          {VIEWS_OVER_TIME_KEYS.map((key) => (
            <span
              key={key}
              className="text-muted-foreground inline-flex items-center gap-1.5 text-xs"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: config[key]?.color }}
              />
              {config[key]?.label}
            </span>
          ))}
        </div>
        <p className="text-muted-foreground mt-2 text-xs">
          {messages.viewsOverTimeHint}
        </p>
      </CardContent>
    </Card>
  );
}
