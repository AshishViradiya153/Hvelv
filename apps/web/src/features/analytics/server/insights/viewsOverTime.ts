import "server-only";

import type { DB } from "@hvelv/db";

import {
  isViewsOverTimeBucket,
  rewriteMonthStartBucket,
  type ViewsOverTime,
  type ViewsOverTimeGranularity,
} from "@/features/analytics/shared/insights/viewsOverTime";
import {
  fillViewsOverTimeBuckets,
  viewsBucketWindow,
  viewsOverTimeBucketSequence,
} from "@/features/analytics/shared/insights/viewsOverTimeBuckets";
import { ApiError } from "@/lib/api/errors";
import { fetchByViewIds } from "@/lib/tinybird/chunkedViewIds";
import { getVersionViewsOverTime } from "@/lib/tinybird/pipes";
import { singleflight } from "@/lib/utils/async/singleflight";
import { formatDateForTinybird } from "@/lib/utils/text/format";

import { runPipe } from "../utils/analyticsHelpers";
import { listExternalViewIds } from "../versions/versionAnalytics";
import { isEmptyScope, resolveViewIdsParam } from "../viewers/viewerAnalytics";
import {
  readViewsOverTime,
  viewsOverTimeCacheKey,
  writeViewsOverTime,
} from "./viewsOverTimeCache";

export interface ViewsOverTimeInput {
  dbClient: DB;
  organizationId: string;
  documentId: string;
  versionNumbers: number[];
  since: Date;
  until: Date;
  granularity: ViewsOverTimeGranularity;
  timeZone: string;
  searchParams: URLSearchParams;
  excludeInternal: boolean;
}

function emptySeries(
  since: Date,
  until: Date,
  granularity: ViewsOverTimeGranularity,
  timeZone: string,
): ViewsOverTime {
  return {
    series: fillViewsOverTimeBuckets(
      viewsOverTimeBucketSequence(since, until, granularity, timeZone),
      [],
    ),
    granularity,
    totalViews: 0,
  };
}

async function computeViewsOverTime(
  input: ViewsOverTimeInput,
): Promise<ViewsOverTime> {
  const {
    dbClient,
    organizationId,
    documentId,
    versionNumbers,
    since,
    until,
    granularity,
    timeZone,
    searchParams,
    excludeInternal,
  } = input;

  const { labels, tooMany } = viewsBucketWindow(
    since,
    until,
    granularity,
    timeZone,
  );
  if (tooMany) {
    throw new ApiError({
      code: "bad_request",
      message: `Time range produces too many ${granularity} buckets; choose a coarser interval.`,
    });
  }

  let scopedViewIds = await resolveViewIdsParam(dbClient, {
    documentId,
    organizationId,
    searchParams,
    since,
    until,
    excludeInternal,
    periodScopedBy: "event",
  });

  if (isEmptyScope(scopedViewIds)) {
    return emptySeries(since, until, granularity, timeZone);
  }

  if (!scopedViewIds && excludeInternal) {
    scopedViewIds = await listExternalViewIds(dbClient, {
      documentId,
      organizationId,
      since,
      until,
      excludeDownloadOnly: true,
      periodScopedBy: "event",
    });
    if (isEmptyScope(scopedViewIds)) {
      return emptySeries(since, until, granularity, timeZone);
    }
  }

  const primaryVersion = versionNumbers[0];
  if (primaryVersion === undefined) {
    return emptySeries(since, until, granularity, timeZone);
  }

  const baseQuery = {
    organizationId,
    documentId,
    ...(versionNumbers.length > 1
      ? { versionNumbers }
      : { versionNumber: primaryVersion }),
    since: formatDateForTinybird(since),
    until: formatDateForTinybird(until),
    granularity,
    timezone: timeZone,
  };
  const fetchRows = (viewIds: string[] | undefined, visitorKeys?: string) =>
    runPipe(
      "versionViewsOverTime",
      getVersionViewsOverTime({
        ...baseQuery,
        ...(viewIds ? { viewIds } : {}),
        ...(visitorKeys ? { visitorKeys } : {}),
      }),
    );

  let resultData: Awaited<ReturnType<typeof fetchRows>>["data"];
  if (scopedViewIds && scopedViewIds.length > 400) {
    // Scoped sets past one URL's budget: chunk by viewId, merge exact visitor sets
    // (uniqExact is not additive).
    const chunkRows = await fetchByViewIds(scopedViewIds, (chunk) =>
      fetchRows(chunk, "1"),
    );
    const byBucket = new Map<
      string,
      { views: number; visitors: Set<string>; newVisitors: Set<string> }
    >();
    for (const row of chunkRows) {
      const agg = byBucket.get(row.bucket) ?? {
        views: 0,
        visitors: new Set<string>(),
        newVisitors: new Set<string>(),
      };
      agg.views += row.views;
      for (const key of row.visitorKeys ?? []) agg.visitors.add(key);
      for (const key of row.newVisitorKeys ?? []) agg.newVisitors.add(key);
      byBucket.set(row.bucket, agg);
    }
    resultData = [...byBucket].map(([bucket, agg]) => ({
      bucket,
      views: agg.views,
      visitors: agg.visitors.size,
      newVisitors: agg.newVisitors.size,
      returningVisitors: Math.max(0, agg.visitors.size - agg.newVisitors.size),
      visitorKeys: undefined,
      newVisitorKeys: undefined,
    }));
  } else {
    resultData = (await fetchRows(scopedViewIds)).data;
  }

  const rows = resultData
    .filter((row) => isViewsOverTimeBucket(row.bucket))
    .map((row) => rewriteMonthStartBucket(row, granularity));
  const series = fillViewsOverTimeBuckets(labels, rows);
  return {
    series,
    granularity,
    totalViews: series.reduce((sum, point) => sum + point.views, 0),
  };
}

/** Cached, single-flight read of the document's views-over-time series. */
export function getViewsOverTime(
  input: ViewsOverTimeInput,
): Promise<ViewsOverTime> {
  const key = viewsOverTimeCacheKey(input);
  return singleflight(`viewsOverTime:${key}`, async () => {
    const cached = await readViewsOverTime(key);
    if (cached) return cached;
    const computed = await computeViewsOverTime(input);
    // An empty range must not pin "no views" for up to a minute while a new
    // view is being recorded.
    if (computed.totalViews > 0) {
      await writeViewsOverTime(key, computed);
    }
    return computed;
  });
}
