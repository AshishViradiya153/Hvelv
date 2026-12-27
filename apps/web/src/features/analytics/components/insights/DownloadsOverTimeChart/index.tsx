"use client";

import { useMemo } from "react";
import { useQueryState } from "nuqs";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";
import { AreaChartComponent } from "@hvelv/ui/components/dottedPatternChart";

import { AnalyticsFilter } from "@/features/analytics/components/panels/AnalyticsFilter";
import { useAnalyticsChartMessages } from "@/features/analytics/components/useAnalyticsChartMessages";
import type { VersionSelection } from "@/features/analytics/components/versions/useVersionSelection";
import useDownloadsOverTime from "@/features/analytics/hooks/query/insights/useDownloadsOverTime";
import type { AnalyticsDataroomFilter } from "@/features/analytics/hooks/useAnalyticsDataroomFilter";
import type { ViewerFilter } from "@/features/analytics/hooks/useViewerFilter";
import type { DownloadsOverTimePoint } from "@/features/analytics/shared/insights/downloadsOverTime";
import {
  defaultViewsOverTimeRange,
  resolveViewsGranularity,
  viewsOverTimeBucketSequence,
} from "@/features/analytics/shared/insights/viewsOverTimeBuckets";
import { ANALYTICS_CHART_COLORS } from "@/features/analytics/shared/utils/chartColors";
import {
  dateFilterTimestamps,
  type DateFilterController,
  type VerifiedFilter,
} from "@/features/content";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { requestErrorMessage } from "@/lib/api/clientErrors";
import { viewsGranularityParser } from "@/lib/localization/nuqs";
import type { OrgScope } from "@/lib/query/orgScope";

import { formatViewsOverTimeBucket } from "../ViewsOverTimeChart/chartModel";

type Props = OrgScope & {
  documentId: string;
  versionSelection: VersionSelection;
  dataroomId?: string | undefined;
  groupId?: string | undefined;
  linkId?: string | undefined;
  dataroom?: AnalyticsDataroomFilter | undefined;
  dateFilter: DateFilterController;
  verified?: VerifiedFilter | undefined;
  viewer?: ViewerFilter | undefined;
  excludeInternal?: boolean | undefined;
};

const KEYS = ["downloads", "downloadActions"] as const;

function placeholderRows(labels: string[]): DownloadsOverTimePoint[] {
  return labels.map((bucket) => ({ bucket, downloads: 0, downloadActions: 0 }));
}

export function DownloadsOverTimeChart({
  organizationSlug,
  organizationId,
  documentId,
  versionSelection,
  dataroomId,
  groupId,
  linkId,
  dataroom,
  dateFilter,
  verified,
  viewer,
  excludeInternal = false,
}: Props) {
  const messages = useAnalyticsChartMessages();
  const timeZone = useResolvedTimezone();
  const [requestedGranularity] = useQueryState(
    "granularity",
    viewsGranularityParser,
  );
  const { effectiveVersionNumbers } = versionSelection;
  const pathVersion =
    [...(effectiveVersionNumbers ?? [])].sort(
      (left, right) => left - right,
    )[0] ??
    versionSelection.defaultVersionNumber ??
    1;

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

  const { series, isFetching, error } = useDownloadsOverTime({
    organizationSlug,
    organizationId,
    documentId,
    versionNumber: pathVersion,
    versionNumbers: effectiveVersionNumbers ?? undefined,
    since,
    until,
    verifiedOnly: verified?.isActive ?? false,
    excludeInternal,
    viewerEmails: viewer?.selectedEmails,
    dataroomId,
    groupId,
    linkId,
    granularity,
    enabled: canFetch,
  });

  const rows = series?.series ?? [];
  const hasData = rows.some(
    (point) => point.downloads > 0 || point.downloadActions > 0,
  );
  const labels = useMemo(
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
  const displayRows = hasData ? rows : placeholderRows(labels);
  const isMuted = isFetching || !hasData;

  const config = useMemo(
    () => ({
      downloads: {
        label: messages.downloads,
        color: ANALYTICS_CHART_COLORS[14],
      },
      downloadActions: {
        label: messages.downloadActions,
        color: ANALYTICS_CHART_COLORS[15],
      },
    }),
    [messages],
  );
  const xAxisFormatter = useMemo(
    () => (value: number | string | undefined) =>
      formatViewsOverTimeBucket(String(value)),
    [],
  );

  return (
    <Card
      aria-labelledby="downloads-over-time-title"
      className="bg-background gap-3 py-4"
    >
      <CardHeader className="px-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle id="downloads-over-time-title">
            {messages.downloadsOverTime}
          </CardTitle>
          <AnalyticsFilter
            organizationSlug={organizationSlug}
            organizationId={organizationId}
            documentId={documentId}
            showViewerFilter={false}
            allowVerified={Boolean(dataroomId)}
            dataroomId={dataroomId}
            dataroom={dataroom}
            groupId={groupId}
            dateFilter={dateFilter}
            verified={verified}
          />
        </div>
      </CardHeader>
      <CardContent className="px-4">
        <div className="bg-background h-[300px] w-full min-w-0 overflow-hidden rounded-md">
          <AreaChartComponent
            data={displayRows.map((point) => ({ ...point }))}
            config={config}
            dataKeys={[...KEYS]}
            xAxisKey="bucket"
            xAxisFormatter={xAxisFormatter}
            xAxisLabel={messages.timeAxis}
            yAxisLabel={messages.downloads}
            yAxisFormatter={(value) => value.toLocaleString()}
            yAxisDomain={isMuted ? [0, 1] : [0, "auto"]}
            allowDecimals={false}
            fillOpacity={0.2}
            interpolationType="monotone"
            isPlaceholder={isMuted}
            tooltipClassName="min-w-0 max-w-[calc(100vw-3rem)] sm:min-w-48"
            ariaLabel={messages.downloadsOverTime}
          />
        </div>
        {error ? (
          <p role="alert" className="text-destructive mt-2 text-xs">
            {requestErrorMessage(error, messages.errorLoadingData)}
          </p>
        ) : !isFetching && !hasData ? (
          <p role="status" className="text-muted-foreground mt-2 text-xs">
            {messages.noData}
          </p>
        ) : null}
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          {KEYS.map((key) => (
            <span
              key={key}
              className="text-muted-foreground inline-flex items-center gap-1.5 text-xs"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: config[key].color }}
              />
              {config[key].label}
            </span>
          ))}
        </div>
        <p className="text-muted-foreground mt-2 text-xs">
          {messages.downloadsOverTimeHint}
        </p>
        {series?.truncated ? (
          <p role="status" className="text-muted-foreground mt-1 text-xs">
            {messages.downloadsDataTruncated}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
