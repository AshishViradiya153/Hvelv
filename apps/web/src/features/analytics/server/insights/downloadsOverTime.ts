import "server-only";

import { db } from "@hvelv/db";

import {
  fillDownloadBuckets,
  type DownloadsOverTime,
} from "@/features/analytics/shared/insights/downloadsOverTime";
import {
  isViewsOverTimeBucket,
  rewriteMonthStartBucket,
  type ViewsOverTimeGranularity,
} from "@/features/analytics/shared/insights/viewsOverTime";
import { viewsBucketWindow } from "@/features/analytics/shared/insights/viewsOverTimeBuckets";
import { ApiError } from "@/lib/api/errors";
import { fetchDocDownloadsOverTime } from "@/lib/tinybird/pipes";
import { singleflight } from "@/lib/utils/async/singleflight";
import { formatDateForTinybird } from "@/lib/utils/text/format";

import { runPipe } from "../utils/analyticsHelpers";
import { listExternalViewIds } from "../versions/versionAnalytics";
import { viewIdsByEmails } from "../viewers/viewerAnalytics";
import {
  downloadsCacheKey,
  readDownloadsOverTime,
  writeDownloadsOverTime,
} from "./downloadsOverTimeCache";

export interface DownloadsOverTimeInput {
  organizationId: string;
  documentId: string;
  versionNumbers: number[];
  since: Date;
  until: Date;
  granularity: ViewsOverTimeGranularity;
  timeZone: string;
  dataroomId?: string | undefined;
  groupId?: string | undefined;
  linkId?: string | undefined;
  verifiedOnly?: boolean | undefined;
  excludeInternal?: boolean | undefined;
  viewerEmails?: readonly string[] | undefined;
}

export async function getDownloadsOverTime(
  input: DownloadsOverTimeInput,
): Promise<DownloadsOverTime> {
  if (input.verifiedOnly && !input.dataroomId) {
    // A verified filter without a room has no meaning. Fail loudly rather than
    // silently returning unverified rows under an apparently filtered chart.
    throw new ApiError({
      code: "bad_request",
      message: "Verified downloads require a data room scope.",
    });
  }

  const cacheKey = downloadsCacheKey(input);

  return singleflight(`downloadsOverTime:${cacheKey}`, async () => {
    const cached = await readDownloadsOverTime(cacheKey);
    if (cached) return cached;

    const { labels, tooMany } = viewsBucketWindow(
      input.since,
      input.until,
      input.granularity,
      input.timeZone,
    );
    if (tooMany) {
      throw new ApiError({
        code: "bad_request",
        message: `Time range produces too many ${input.granularity} buckets; choose a coarser interval.`,
      });
    }

    // Viewer/internal filters resolve to view ids server-side (the pipe
    // cannot join Postgres viewer rows), mirroring views-over-time.
    let scopedViewIds: string[] | undefined;
    if (input.viewerEmails && input.viewerEmails.length > 0) {
      scopedViewIds = await viewIdsByEmails(db, {
        documentId: input.documentId,
        organizationId: input.organizationId,
        since: input.since,
        until: input.until,
        excludeInternal: input.excludeInternal ?? false,
        periodScopedBy: "event",
        ...(input.dataroomId ? { dataroomId: input.dataroomId } : {}),
        ...(input.groupId ? { groupId: input.groupId } : {}),
        ...(input.linkId ? { linkId: input.linkId } : {}),
        viewerEmails: [...input.viewerEmails],
      });
    } else if (input.excludeInternal) {
      scopedViewIds = await listExternalViewIds(db, {
        documentId: input.documentId,
        organizationId: input.organizationId,
        since: input.since,
        until: input.until,
        periodScopedBy: "event",
        excludeDownloadOnly: true,
      });
    }
    if (scopedViewIds && scopedViewIds.length === 0) {
      const empty: DownloadsOverTime = {
        series: fillDownloadBuckets(labels, []),
        granularity: input.granularity,
        totalDownloads: 0,
        totalActions: 0,
      };
      await writeDownloadsOverTime(cacheKey, empty);
      return empty;
    }

    const result = await runPipe(
      "documentDownloadsOverTime",
      fetchDocDownloadsOverTime({
        organizationId: input.organizationId,
        documentId: input.documentId,
        ...(input.dataroomId ? { dataroomId: input.dataroomId } : {}),
        ...(input.groupId ? { groupId: input.groupId } : {}),
        ...(input.linkId ? { linkId: input.linkId } : {}),
        versionNumbers: input.versionNumbers,
        ...(input.dataroomId
          ? { verifiedOnly: input.verifiedOnly ?? false }
          : {}),
        ...(scopedViewIds ? { viewIds: scopedViewIds } : {}),
        since: formatDateForTinybird(input.since),
        until: formatDateForTinybird(input.until),
        granularity: input.granularity,
        timezone: input.timeZone,
      }),
    );

    const rows = result.data
      .map((row) => rewriteMonthStartBucket(row, input.granularity))
      .filter((row) => isViewsOverTimeBucket(row.bucket));
    const series = fillDownloadBuckets(labels, rows);
    const value: DownloadsOverTime = {
      series,
      granularity: input.granularity,
      totalDownloads: series.reduce((sum, point) => sum + point.downloads, 0),
      totalActions: series.reduce(
        (sum, point) => sum + point.downloadActions,
        0,
      ),
      ...(result.truncated ? { truncated: true } : {}),
    };
    await writeDownloadsOverTime(cacheKey, value);
    return value;
  });
}
