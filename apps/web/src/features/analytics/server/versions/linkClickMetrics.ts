import "server-only";

import type { DB } from "@hvelv/db";

import { runPipe } from "@/features/analytics/server/utils/analyticsHelpers";
import { listExternalViewIds } from "@/features/analytics/server/versions/versionAnalytics";
import { parseOptionalVersionNumbers } from "@/features/analytics/server/versions/viewParams";
import {
  isEmptyScope,
  resolveViewIdsParam,
} from "@/features/analytics/server/viewers/viewerAnalytics";
import { type LinkClickMetrics } from "@/features/analytics/shared/utils/analytics.ts";
import {
  EMPTY_LINK_CLICK_METRICS,
  pickLinkClickMetrics,
} from "@/features/analytics/shared/utils/linkClickMetrics.ts";
import { readExcludeInternal } from "@/features/analytics/shared/versions/versionAnalyticsParams.ts";
import { fetchByViewIds } from "@/lib/tinybird/chunkedViewIds";
import { getLinkClickMetrics } from "@/lib/tinybird/pipes";
import { formatDateForTinybird } from "@/lib/utils/text/format";

type LinkClickMetricsInput = {
  dbClient: DB;
  organizationId: string;
  documentId: string;
  linkId?: string | undefined;
  searchParams: URLSearchParams;
  since?: Date | undefined;
  until?: Date | undefined;
};

/** Click-only metrics scoped like page analytics: same views, same audience. */
export async function linkClickMetrics(
  input: LinkClickMetricsInput,
): Promise<LinkClickMetrics> {
  const {
    dbClient,
    organizationId,
    documentId,
    linkId,
    searchParams,
    since,
    until,
  } = input;

  const doc = await dbClient.query.document.findFirst({
    columns: { id: true },
    where: { id: documentId, organizationId, status: "active" },
  });
  if (!doc) return { ...EMPTY_LINK_CLICK_METRICS };

  const periodEnd = until ?? new Date();
  const excludeInternal = readExcludeInternal(searchParams);
  const versionNumbers = parseOptionalVersionNumbers(searchParams);

  const scopedViewIds = await resolveViewIdsParam(dbClient, {
    documentId,
    organizationId,
    searchParams,
    since: since ?? undefined,
    until: periodEnd,
    excludeInternal,
    periodScopedBy: "event",
  });
  if (isEmptyScope(scopedViewIds)) return { ...EMPTY_LINK_CLICK_METRICS };

  let viewIds = scopedViewIds;
  if (!viewIds && excludeInternal) {
    viewIds = await listExternalViewIds(dbClient, {
      documentId,
      organizationId,
      since: since ?? undefined,
      until: periodEnd,
      periodScopedBy: "event",
      excludeDownloadOnly: true,
    });
    if (viewIds.length === 0) return { ...EMPTY_LINK_CLICK_METRICS };
  }

  const baseQuery = {
    organizationId,
    documentId,
    ...(linkId ? { linkId } : {}),
    ...(versionNumbers ? { versionNumbers } : {}),
    ...(since ? { since: formatDateForTinybird(since) } : {}),
    until: formatDateForTinybird(periodEnd),
  };
  const fetchMetrics = (ids: string[] | undefined, visitorKeys?: string) =>
    runPipe(
      "linkClickMetrics",
      getLinkClickMetrics({
        ...baseQuery,
        ...(ids ? { viewIds: ids } : {}),
        ...(visitorKeys ? { visitorKeys } : {}),
      }),
    );

  if (viewIds && viewIds.length > 400) {
    // Chunked: totalClicks sums; uniqueVisitors merges exact key sets
    // (uniqExactIf is not additive).
    const chunkRows = await fetchByViewIds(viewIds, (chunk) =>
      fetchMetrics(chunk, "1"),
    );
    const visitors = new Set<string>();
    let totalClicks = 0;
    for (const row of chunkRows) {
      totalClicks += row.totalClicks;
      for (const key of row.visitorKeys ?? []) visitors.add(key);
    }
    return { totalClicks, uniqueVisitors: visitors.size };
  }

  const result = await fetchMetrics(viewIds);
  return pickLinkClickMetrics(result.data);
}
