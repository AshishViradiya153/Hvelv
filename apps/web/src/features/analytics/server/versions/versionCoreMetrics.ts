import "server-only";

import type { DB } from "@hvelv/db";

import { runPipe } from "@/features/analytics/server/utils/analyticsHelpers";
import { listExternalViewIds } from "@/features/analytics/server/versions/versionAnalytics";
import { parseVersionNumbers } from "@/features/analytics/server/versions/viewParams";
import {
  isEmptyScope,
  listViewIds,
  resolveViewIdsParam,
} from "@/features/analytics/server/viewers/viewerAnalytics";
import { engagementRate } from "@/features/analytics/shared/metrics/viewSessions";
import {
  completionPct,
  type CoreMetrics,
} from "@/features/analytics/shared/utils/analytics.ts";
import { readExcludeInternal } from "@/features/analytics/shared/versions/versionAnalyticsParams.ts";
import {
  fetchByViewIds,
  flatMapViewIdChunks,
} from "@/lib/tinybird/chunkedViewIds";
import {
  getDocumentVisits,
  getVersionBounceMetrics,
  getVersionCoreMetrics,
  getVideoVisitsByView,
} from "@/lib/tinybird/pipes";
import { formatDateForTinybird } from "@/lib/utils/text/format";

import { loadDocumentVersionContext } from "./documentVersionContext";

type VideoVisitRow = Awaited<
  ReturnType<typeof getVideoVisitsByView>
>["data"][number];
type DocumentVisitRow = Awaited<
  ReturnType<typeof getDocumentVisits>
>["data"][number];

async function fetchVideoVisitRows(
  params: Parameters<typeof getVideoVisitsByView>[0],
): Promise<VideoVisitRow[]> {
  const { viewIds, ...rest } = params;
  return flatMapViewIdChunks(viewIds, async (chunk) => {
    const response = await getVideoVisitsByView({ ...rest, viewIds: chunk });
    return response.data;
  });
}

async function fetchDocumentVisitRows(
  params: Parameters<typeof getDocumentVisits>[0],
): Promise<DocumentVisitRow[]> {
  const { viewIds, ...rest } = params;
  return fetchByViewIds(viewIds, (chunk) =>
    getDocumentVisits({ ...rest, viewIds: chunk }),
  );
}

export function completionForView(
  byVersion: ReadonlyMap<number, number>,
  versionLengths: ReadonlyMap<number, number | null>,
): number {
  let best = 0;
  for (const [versionNumber, uniqueDuration] of byVersion) {
    const documentLength = versionLengths.get(versionNumber);
    if (!documentLength || Number.isNaN(documentLength)) continue;
    const percentage = (uniqueDuration / 1000 / documentLength) * 100;
    if (Number.isNaN(percentage) || !Number.isFinite(percentage)) continue;
    best = Math.max(best, Math.min(100, percentage));
  }
  return best;
}

/** Marks a metric as combined so the UI never presents it as per-version. */
function markAggregatedVersions(
  metrics: CoreMetrics,
  versions: readonly number[],
): CoreMetrics {
  return versions.length > 1
    ? { ...metrics, aggregatedVersions: [...versions] }
    : metrics;
}

export type VersionCoreMetricsInput = {
  dbClient: DB;
  organizationId: string;
  documentId: string;
  versionNumber: number;
  searchParams: URLSearchParams;
  since?: Date | undefined;
  until?: Date | undefined;
};

export async function versionCoreMetrics(
  input: VersionCoreMetricsInput,
): Promise<CoreMetrics> {
  const {
    dbClient,
    organizationId,
    documentId,
    versionNumber,
    searchParams,
    since,
    until,
  } = input;

  const excludeInternal = readExcludeInternal(searchParams);
  const versionsToValidate = parseVersionNumbers(searchParams, versionNumber);
  let bounceMetrics: Partial<CoreMetrics> = {};
  const finalizeMetrics = (metrics: CoreMetrics): CoreMetrics => ({
    ...markAggregatedVersions(metrics, versionsToValidate),
    ...bounceMetrics,
  });

  const context = await loadDocumentVersionContext(dbClient, {
    organizationId,
    documentId,
    versionNumbers: versionsToValidate,
  });
  if (!context) {
    return finalizeMetrics(emptyMetrics());
  }
  const { flags: docFlags, versionCountMap, versionLengthMap } = context;

  const periodEnd = until ?? new Date();

  const scopedViewIds = await resolveViewIdsParam(dbClient, {
    documentId,
    organizationId,
    searchParams,
    since: since ?? undefined,
    until: periodEnd,
    excludeInternal,
    periodScopedBy: "event",
  });
  if (isEmptyScope(scopedViewIds)) {
    return finalizeMetrics(emptyMetrics());
  }

  let scopeViewIds = scopedViewIds;
  if (!scopeViewIds && excludeInternal) {
    scopeViewIds = await listExternalViewIds(dbClient, {
      documentId,
      organizationId,
      since: since ?? undefined,
      until: periodEnd,
      excludeDownloadOnly: true,
      periodScopedBy: "event",
    });
    if (scopeViewIds.length === 0) {
      return finalizeMetrics(emptyMetrics());
    }
  }

  // Single-version unscoped reads use ONE version_core_metrics call (totals+bounce+completion share
  // its population); scoped/multi-version reads keep the chunked JS path below.
  const useCoreMetricsPipe =
    !docFlags.isAudioOrVideo &&
    scopeViewIds === undefined &&
    versionsToValidate.length === 1;

  try {
    if (!docFlags.isAudioOrVideo && !useCoreMetricsPipe) {
      const bounceRows = await fetchByViewIds(scopeViewIds, (chunk) =>
        runPipe(
          "versionBounceMetrics",
          getVersionBounceMetrics({
            organizationId,
            documentId,
            ...(versionsToValidate.length > 1
              ? { versionNumbers: versionsToValidate }
              : { versionNumber: versionsToValidate[0] }),
            ...(since ? { since: formatDateForTinybird(since) } : {}),
            until: formatDateForTinybird(periodEnd),
            ...(chunk.length > 0 ? { viewIds: chunk } : {}),
          }),
        ),
      );
      const total = bounceRows.reduce((sum, row) => sum + row.totalViews, 0);
      const bounced = bounceRows.reduce(
        (sum, row) => sum + row.bouncedViews,
        0,
      );
      bounceMetrics = {
        bouncedViews: bounced,
        engagementRate: engagementRate(total, bounced),
      };
    }
  } catch (error) {
    // Bounce is supplementary: never fail core metrics because of it.
    console.error("Failed to get version bounce metrics:", error);
  }

  const { isAudioOrVideo } = docFlags;

  if (isAudioOrVideo) {
    const viewIds =
      scopeViewIds ??
      (await listViewIds(dbClient, {
        documentId,
        organizationId,
        since: since ?? undefined,
        until: periodEnd,
        excludeInternal: false,
        periodScopedBy: "event",
      }));

    if (viewIds.length === 0) {
      return finalizeMetrics(emptyMetrics());
    }

    const videoVisitResult = await fetchVideoVisitRows({
      organizationId,
      viewIds,
      ...(since ? { since: formatDateForTinybird(since) } : {}),
      until: formatDateForTinybird(periodEnd),
    });

    const versionSet = new Set(versionsToValidate);
    const filteredVisits = videoVisitResult.filter((visit) =>
      visit.versionNumber ? versionSet.has(visit.versionNumber) : false,
    );

    if (filteredVisits.length === 0) {
      return finalizeMetrics(emptyMetrics());
    }

    const byView = new Map<
      string,
      { uniqueDurationMs: number; byVersion: Map<number, number> }
    >();

    for (const visit of filteredVisits) {
      if (!visit.versionNumber) continue;
      const existing = byView.get(visit.viewId);
      if (!existing) {
        byView.set(visit.viewId, {
          uniqueDurationMs: visit.uniqueDuration,
          byVersion: new Map([[visit.versionNumber, visit.uniqueDuration]]),
        });
        continue;
      }
      existing.uniqueDurationMs += visit.uniqueDuration;
      const versionDuration = existing.byVersion.get(visit.versionNumber) ?? 0;
      if (visit.uniqueDuration > versionDuration) {
        existing.byVersion.set(visit.versionNumber, visit.uniqueDuration);
      }
    }

    const uniqueViews = Array.from(byView.values());
    const totalViews = uniqueViews.length;

    if (totalViews === 0) {
      return finalizeMetrics(emptyMetrics());
    }

    const totalDurationMs = uniqueViews.reduce(
      (sum, uniqueView) => sum + uniqueView.uniqueDurationMs,
      0,
    );
    const avgDurationSeconds = totalDurationMs / 1000 / totalViews;

    const completionPercentages = uniqueViews.map((visit) =>
      completionForView(visit.byVersion, versionLengthMap),
    );

    const avgCompletionPercentage =
      completionPercentages.reduce(
        (sum, completionPercentage) => sum + completionPercentage,
        0,
      ) / completionPercentages.length;

    const totalViewTimeSeconds = totalDurationMs / 1000;

    return finalizeMetrics({
      totalViews,
      avgCompletionPercentage: Math.round(avgCompletionPercentage * 10) / 10,
      avgDurationMinutes: avgDurationSeconds / 60,
      avgDurationSeconds,
      totalViewTimeSeconds: Math.round(totalViewTimeSeconds),
    });
  }

  if (useCoreMetricsPipe) {
    const onlyVersion = versionsToValidate[0] as number;
    const pageCount = versionCountMap.get(onlyVersion) ?? context.fallbackCount;
    const { data } = await getVersionCoreMetrics({
      organizationId,
      documentId,
      versionNumber: onlyVersion,
      pageCount,
      ...(since ? { since: formatDateForTinybird(since) } : {}),
      until: formatDateForTinybird(periodEnd),
    });
    const row = data[0];
    if (!row || row.totalViews === 0) {
      bounceMetrics = {
        bouncedViews: 0,
        engagementRate: engagementRate(0, 0),
      };
      return finalizeMetrics(emptyMetrics());
    }
    bounceMetrics = {
      bouncedViews: row.bouncedViews,
      engagementRate: engagementRate(row.totalViews, row.bouncedViews),
    };
    return finalizeMetrics({
      totalViews: row.totalViews,
      avgCompletionPercentage:
        Math.round(row.avgCompletionPercentage * 10) / 10,
      avgDurationMinutes: row.avgDurationMinutes,
      avgDurationSeconds: row.avgDurationSeconds,
      totalViewTimeSeconds: Math.round(row.totalDurationMs / 1000),
    });
  }

  const baseTinybirdQuery = {
    organizationId,
    documentId,
    ...(versionsToValidate.length > 1
      ? { versionNumbers: versionsToValidate }
      : { versionNumber: versionsToValidate[0] }),
    ...(since ? { since: formatDateForTinybird(since) } : {}),
    until: formatDateForTinybird(periodEnd),
  };

  const scopedList =
    scopeViewIds ??
    (await listViewIds(dbClient, {
      documentId,
      organizationId,
      since: since ?? undefined,
      until: periodEnd,
      excludeInternal,
      periodScopedBy: "event",
    }));

  const tinybirdQuery = { ...baseTinybirdQuery, viewIds: scopedList };

  const visitRows = await fetchDocumentVisitRows(tinybirdQuery);

  const completionFor = (visit: (typeof visitRows)[number]): number => {
    if (!visit.versionNumber) return 0;
    const totalCount =
      versionCountMap.get(visit.versionNumber) ?? context.fallbackCount;
    if (totalCount === 0) return 0;
    return completionPct(visit.uniquePagesCount, totalCount);
  };

  const mean = (values: number[]) =>
    values.length > 0
      ? values.reduce((sum, p) => sum + p, 0) / values.length
      : 0;

  // One completion per view (its furthest read), matching `totalViews`.
  const completionPerView = (): number[] => {
    const best = new Map<string, number>();
    for (const visit of visitRows) {
      const pct = completionFor(visit);
      best.set(visit.viewId, Math.max(best.get(visit.viewId) ?? 0, pct));
    }
    return Array.from(best.values());
  };

  const totalViewTimeSeconds = visitRows.reduce(
    (sum, visit) => sum + visit.sumDuration / 1000,
    0,
  );

  // Scoped views re-derive totals from the document-visit rows (doc totals
  // would double-count out-of-scope views).
  {
    if (!visitRows.length) {
      return finalizeMetrics(emptyMetrics());
    }
    const totalViews = new Set(visitRows.map((visitRow) => visitRow.viewId))
      .size;
    const avgCompletionPercentage = mean(completionPerView());
    const avgDurationSeconds =
      totalViews > 0 ? totalViewTimeSeconds / totalViews : 0;
    return finalizeMetrics({
      totalViews,
      avgCompletionPercentage: Math.round(avgCompletionPercentage * 10) / 10,
      avgDurationMinutes: avgDurationSeconds / 60,
      avgDurationSeconds,
      totalViewTimeSeconds: Math.round(totalViewTimeSeconds),
    });
  }
}
function emptyMetrics(): CoreMetrics {
  return {
    totalViews: 0,
    avgCompletionPercentage: 0,
    avgDurationMinutes: 0,
    avgDurationSeconds: 0,
    totalViewTimeSeconds: 0,
  };
}
