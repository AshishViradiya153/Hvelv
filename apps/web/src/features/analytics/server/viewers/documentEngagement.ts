import "server-only";

import type { DB } from "@hvelv/db";
import { safeTrimOrUndefined } from "@hvelv/shared/lib/safeTrim";

import { viewFlags } from "@/features/analytics/server/queries/shared/viewFlags";
import { runPipe } from "@/features/analytics/server/utils/analyticsHelpers";
import {
  completionPct,
  type DocumentTypeFlags,
} from "@/features/analytics/shared/utils/analytics.ts";
import { readExcludeInternal } from "@/features/analytics/shared/versions/versionAnalyticsParams.ts";
import type {
  EngagedViewer,
  EngagedViewersResult,
} from "@/features/analytics/shared/viewers/documentEngagement.ts";
import {
  ANON_VIEWER,
  parseViewerEmails,
} from "@/features/analytics/shared/viewers/viewerFilterParams.ts";
import { readSearchParamString, VERIFIED_VALUE } from "@/features/content";
import { chunkArray, mapWithConcurrency } from "@/lib/async/mapWithConcurrency";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";
import {
  fetchByViewIds,
  flatMapViewIdChunks,
} from "@/lib/tinybird/chunkedViewIds";
import {
  getDocumentViewerDownloads,
  getDocumentViewerEngagement,
} from "@/lib/tinybird/pipes";
import { formatDateForTinybird } from "@/lib/utils/text/format";

import { loadDocumentVersionContext } from "../versions/documentVersionContext";
import { listExternalViewIds } from "../versions/versionAnalytics";
import { completionForView } from "../versions/versionCoreMetrics";
import {
  isEmptyScope,
  listViewIds,
  resolveViewIdsParam,
} from "./viewerAnalytics";

const VIEW_LOOKUP_CHUNK_SIZE = 500;
/** A ranked table: keep the payload bounded even for a heavily viewed document. */
const MAX_ENGAGED_VIEWERS = 500;
const MAX_ENGAGEMENT_ROWS = 100_000;
/** Tinybird returns at most this many download viewers; meta lookups stay at 500. */
const MAX_DOWNLOAD_ROWS = 1000;

type EngagementRow = Awaited<
  ReturnType<typeof getDocumentViewerEngagement>
>["data"][number];

type ViewMeta = {
  viewerId: string | null;
  viewerName: string | null;
  viewerEmail: string | null;
  isInternal: boolean;
  isEmailVerified: boolean;
  viewedAt: Date;
};

type DownloadRow = Awaited<
  ReturnType<typeof getDocumentViewerDownloads>
>["data"][number];

type ViewerAccumulator = Omit<ViewMeta, "viewedAt"> & {
  key: string;
  viewIds: Set<string>;
  bestCompletionByView: Map<string, number>;
  totalDurationMs: number;
  lastViewed: Date;
  lastDownloaded: Date | null;
};

/** One grouping rule for engagement events, view meta and download rows. */
function viewerKey(meta: ViewMeta | undefined): string {
  return meta?.viewerEmail || meta?.viewerId || ANON_VIEWER;
}

function createAccumulator(
  key: string,
  meta: ViewMeta | undefined,
): ViewerAccumulator {
  return {
    key,
    viewerId: meta?.viewerId || null,
    viewerName: meta?.viewerName || null,
    viewerEmail: meta?.viewerEmail || null,
    isInternal: meta?.isInternal ?? false,
    isEmailVerified: meta?.isEmailVerified ?? false,
    viewIds: new Set(),
    bestCompletionByView: new Map(),
    totalDurationMs: 0,
    lastViewed: meta?.viewedAt ?? new Date(0),
    lastDownloaded: null,
  };
}

async function viewMetaByViewIds(
  client: DB,
  organizationId: string,
  viewIds: string[],
): Promise<Map<string, ViewMeta>> {
  const result = new Map<string, ViewMeta>();
  const chunks = chunkArray(viewIds, VIEW_LOOKUP_CHUNK_SIZE);
  const parts = await mapWithConcurrency(chunks, 4, async (chunk) => {
    const views = await client.query.View.findMany({
      where: { id: { in: chunk }, organizationId },
      columns: {
        id: true,
        viewerId: true,
        viewerName: true,
        viewerEmail: true,
        verified: true,
        viewedAt: true,
      },
      with: {
        Viewer: { columns: { email: true, verified: true, isInternal: true } },
      },
    });
    return views.map((view) => {
      const flags = viewFlags(view);
      return {
        id: view.id,
        meta: {
          viewerId: view.viewerId || null,
          viewerName: view.viewerName?.trim() || null,
          viewerEmail:
            view.viewerEmail?.trim() || view.Viewer?.email.trim() || null,
          isInternal: flags.isInternal,
          isEmailVerified: flags.isEmailVerified,
          viewedAt: view.viewedAt,
        },
      };
    });
  });
  for (const part of parts) {
    for (const view of part) result.set(view.id, view.meta);
  }
  return result;
}

async function viewMetaByViewerIds(
  client: DB,
  organizationId: string,
  viewerIds: string[],
  documentId: string,
): Promise<Map<string, ViewMeta>> {
  const result = new Map<string, ViewMeta>();
  const lookup = async (ids: string[], documentScoped: boolean) => {
    const chunks = chunkArray(ids, VIEW_LOOKUP_CHUNK_SIZE);
    return mapWithConcurrency(chunks, 4, async (chunk) => {
      const views = await client.query.View.findMany({
        where: {
          viewerId: { in: chunk },
          organizationId,
          ...(documentScoped ? { documentId } : {}),
        },
        columns: {
          id: true,
          viewerId: true,
          viewerName: true,
          viewerEmail: true,
          viewedAt: true,
        },
        with: {
          Viewer: {
            columns: { email: true, verified: true, isInternal: true },
          },
        },
      });
      return views.map((view) => {
        const flags = viewFlags(view);
        return {
          viewerId: view.viewerId || "",
          meta: {
            viewerId: view.viewerId || null,
            viewerName: view.viewerName?.trim() || null,
            viewerEmail:
              view.viewerEmail?.trim() || view.Viewer?.email.trim() || null,
            isInternal: flags.isInternal,
            isEmailVerified: flags.isEmailVerified,
            viewedAt: view.viewedAt,
          } satisfies ViewMeta,
        };
      });
    });
  };
  const collect = (parts: Awaited<ReturnType<typeof lookup>>) => {
    for (const part of parts) {
      for (const { viewerId, meta } of part) {
        const current = result.get(viewerId);
        if (!current || current.viewedAt < meta.viewedAt) {
          result.set(viewerId, meta);
        }
      }
    }
  };

  // Prefer this document's views so activity elsewhere cannot supply a name;
  // room-landing downloads fall back to org+contact.
  collect(await lookup(viewerIds, true));
  const missing = viewerIds.filter((id) => !result.has(id));
  if (missing.length > 0) collect(await lookup(missing, false));
  return result;
}

type EngagedViewersQuery = {
  dbClient: DB;
  organizationId: string;
  documentId: string;
  versions: number[];
  searchParams: URLSearchParams;
  since?: Date | undefined;
  until?: Date | undefined;
};

/** Completion is derived here from Postgres version metadata so the table agrees with core metrics. */
export async function getDocumentEngagedViewers(
  input: EngagedViewersQuery,
): Promise<EngagedViewersResult> {
  const {
    dbClient,
    organizationId,
    documentId,
    versions,
    searchParams,
    since,
    until,
  } = input;

  if (versions.length === 0) return { viewers: [], total: 0 };

  const context = await loadDocumentVersionContext(dbClient, {
    organizationId,
    documentId,
    versionNumbers: versions,
  });
  if (!context) return { viewers: [], total: 0 };

  const { flags } = context;
  // Link documents are click-only: dwell and completion do not exist.
  if (flags.isLink) return { viewers: [], total: 0 };

  const uniqueVersions = [...new Set(versions)];

  const periodEnd = until ?? new Date();
  const excludeInternal = readExcludeInternal(searchParams);
  const scopedViewIds = await resolveViewIdsParam(dbClient, {
    documentId,
    organizationId,
    searchParams,
    since: since ?? undefined,
    until: periodEnd,
    excludeInternal,
    periodScopedBy: "event",
  });
  if (isEmptyScope(scopedViewIds)) return { viewers: [], total: 0 };

  let scopeViewIds = scopedViewIds;
  // Unscoped: enumerate view ids under the same ceiling as filtered
  // paths (loud failure past it) instead of one unbounded pipe scan.
  if (!scopeViewIds) {
    scopeViewIds = excludeInternal
      ? await listExternalViewIds(dbClient, {
          documentId,
          organizationId,
          since: since ?? undefined,
          until: periodEnd,
          periodScopedBy: "event",
          excludeDownloadOnly: true,
        })
      : await listViewIds(dbClient, {
          documentId,
          organizationId,
          since: since ?? undefined,
          until: periodEnd,
          excludeInternal,
          periodScopedBy: "event",
        });
    if (scopeViewIds.length === 0) return { viewers: [], total: 0 };
  }

  const versionScope =
    uniqueVersions.length > 1
      ? { versionNumbers: uniqueVersions }
      : { versionNumber: uniqueVersions[0] };

  const tinybirdSince = since ? formatDateForTinybird(since) : undefined;
  const tinybirdUntil = formatDateForTinybird(periodEnd);
  const dataroomId = safeTrimOrUndefined(searchParams.get("dataroomId"));
  const groupId = safeTrimOrUndefined(searchParams.get("groupId"));

  const rows = await fetchByViewIds(scopeViewIds, (viewIds) =>
    runPipe(
      "documentViewerEngagement",
      getDocumentViewerEngagement({
        organizationId,
        documentId,
        kind: flags.isAudioOrVideo ? "video" : "page",
        ...versionScope,
        ...(viewIds.length > 0 && { viewIds }),
        ...(tinybirdSince && { since: tinybirdSince }),
        until: tinybirdUntil,
      }),
    ),
  );

  // Belt-and-suspenders bound: enumeration caps views, not rows/views.
  const rowTruncated = rows.length > MAX_ENGAGEMENT_ROWS;
  const cappedRows = rowTruncated ? rows.slice(0, MAX_ENGAGEMENT_ROWS) : rows;
  const viewMeta = await viewMetaByViewIds(dbClient, organizationId, [
    ...new Set(cappedRows.map((row) => row.viewId)),
  ]);
  const linkId = safeTrimOrUndefined(searchParams.get("linkId"));
  const verifiedOnly =
    readSearchParamString(
      searchParams,
      QUERY_KEYS.documentAnalytics.verifiedOnly,
    ) === VERIFIED_VALUE;
  // Downloads merge must honor verified-only too: resolveViewIdsParam
  // already narrowed engagement to verified views, so scope download
  // fetching to those viewers instead of widening to every downloader.
  let verifiedViewerIds: string[] | null = null;
  if (verifiedOnly && Array.isArray(scopeViewIds)) {
    const scopedMeta = await viewMetaByViewIds(
      dbClient,
      organizationId,
      scopeViewIds,
    );
    verifiedViewerIds = [
      ...new Set(
        [...scopedMeta.values()]
          .map((meta) => meta.viewerId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
  }
  const viewerFilterActive =
    searchParams.has("viewIds") ||
    parseViewerEmails(searchParams) !== undefined ||
    verifiedViewerIds !== null;
  const scopedViewerIds = viewerFilterActive
    ? [
        ...new Set([
          ...[...viewMeta.values()]
            .map((meta) => meta.viewerId)
            .filter((id): id is string => Boolean(id)),
          ...(verifiedViewerIds ?? []),
        ]),
      ]
    : [];

  // A viewer filter that resolves to no contacts must not widen the download
  // scope to everyone who downloaded the document.
  const fetchDownloadRows = (viewerIds: string[] | undefined) =>
    getDocumentViewerDownloads({
      organizationId,
      documentId,
      ...(dataroomId && { dataroomId }),
      ...(groupId && { groupId }),
      ...(linkId && { linkId }),
      ...(viewerIds && viewerIds.length > 0 && { viewerIds }),
      ...(uniqueVersions.length > 0 && {
        versionNumbers: uniqueVersions,
      }),
      ...(tinybirdSince && { since: tinybirdSince }),
      until: tinybirdUntil,
      limit: MAX_DOWNLOAD_ROWS,
    }).then((response) => response.data);

  // Viewer lists past one URL's budget chunk like every other producer;
  // download rows are per-viewer so merging is additive (re-capped below).
  const downloadRows =
    viewerFilterActive && scopedViewerIds.length === 0
      ? []
      : scopedViewerIds.length > 400
        ? (
            await flatMapViewIdChunks(scopedViewerIds, (chunk) =>
              fetchDownloadRows(chunk),
            )
          )
            .sort(
              (a, b) =>
                Date.parse(b.lastDownloaded) - Date.parse(a.lastDownloaded),
            )
            .slice(0, MAX_DOWNLOAD_ROWS)
        : await fetchDownloadRows(
            scopedViewerIds.length > 0 ? scopedViewerIds : undefined,
          );

  // A full download page means the pipe may have more rows: say so, like the
  // engagement-row cap below, instead of silently undercounting totals.
  const downloadsTruncated = downloadRows.length >= MAX_DOWNLOAD_ROWS;

  // Metadata is only needed for downloaders not already known from engagement.
  // Bounding that set keeps the View lookup to a single 500-id chunk.
  const knownViewerIds = new Set(
    [...viewMeta.values()]
      .map((meta) => meta.viewerId)
      .filter((id): id is string => Boolean(id)),
  );
  const downloadTimestamp = (value: string): number => {
    const time = Date.parse(value);
    return Number.isNaN(time) ? 0 : time;
  };
  const downloadViewerIds = [
    ...new Set(
      downloadRows
        .filter(
          (row): row is DownloadRow & { viewerId: string } =>
            Boolean(row.viewerId) && !knownViewerIds.has(row.viewerId),
        )
        .sort(
          (a, b) =>
            downloadTimestamp(b.lastDownloaded) -
            downloadTimestamp(a.lastDownloaded),
        )
        .map((row) => row.viewerId),
    ),
  ].slice(0, MAX_ENGAGED_VIEWERS);

  const downloadViewerMeta = await viewMetaByViewerIds(
    dbClient,
    organizationId,
    downloadViewerIds,
    documentId,
  );

  // The exclude-internal toggle also applies to download-only viewers; a
  // contact seen only on another document still carries the internal flag.
  const internalViewerIds = new Set(
    [...viewMeta.values()]
      .filter((meta) => meta.isInternal)
      .map((meta) => meta.viewerId)
      .filter((id): id is string => Boolean(id)),
  );
  const scopedDownloadRows = excludeInternal
    ? downloadRows.filter(
        (row) =>
          !internalViewerIds.has(row.viewerId) &&
          !downloadViewerMeta.get(row.viewerId)?.isInternal,
      )
    : downloadRows;

  const viewers = aggregateEngagedViewers({
    rows: cappedRows,
    downloadRows: scopedDownloadRows,
    viewMeta,
    downloadViewerMeta,
    flags,
    versionCountMap: context.versionCountMap,
    versionLengthMap: context.versionLengthMap,
    fallbackCount: context.fallbackCount,
  });

  return {
    viewers: viewers.slice(0, MAX_ENGAGED_VIEWERS),
    total: viewers.length,
    ...(rowTruncated || downloadsTruncated ? { truncated: true } : {}),
  };
}

function aggregateEngagedViewers(input: {
  rows: EngagementRow[];
  downloadRows: DownloadRow[];
  viewMeta: Map<string, ViewMeta>;
  downloadViewerMeta?: Map<string, ViewMeta> | undefined;
  flags: DocumentTypeFlags;
  versionCountMap: Map<number, number>;
  versionLengthMap: Map<number, number | null>;
  fallbackCount: number;
}): EngagedViewer[] {
  const {
    rows,
    downloadRows,
    viewMeta,
    downloadViewerMeta,
    flags,
    versionCountMap,
    versionLengthMap,
    fallbackCount,
  } = input;
  const accumulators = new Map<string, ViewerAccumulator>();

  // Download rows carry the contact id, not the per-document view id, so map
  // contact id to the same email-based key engagement rows use.
  const keyByContactId = new Map<string, string>();
  for (const meta of viewMeta.values()) {
    keyByContactId.set(meta.viewerId ?? "", viewerKey(meta));
  }

  for (const row of rows) {
    const meta = viewMeta.get(row.viewId);
    // Group by email like the viewer filter does; the contact id is only used
    // to link to the contact page, so two sessions for one address stay one row.
    const key = viewerKey(meta);
    let accumulator = accumulators.get(key);
    if (!accumulator) {
      accumulator = createAccumulator(key, meta);
      accumulators.set(key, accumulator);
    }

    accumulator.viewIds.add(row.viewId);
    accumulator.totalDurationMs += flags.isAudioOrVideo
      ? row.uniqueDuration
      : row.sumDuration;
    if (meta && meta.viewedAt > accumulator.lastViewed) {
      accumulator.lastViewed = meta.viewedAt;
    }
    accumulator.isInternal ||= meta?.isInternal ?? false;
    accumulator.isEmailVerified ||= meta?.isEmailVerified ?? false;

    const completion = flags.isAudioOrVideo
      ? completionForView(
          new Map([[row.versionNumber, row.uniqueDuration]]),
          versionLengthMap,
        )
      : completionPct(
          row.uniquePagesCount,
          versionCountMap.get(row.versionNumber) ?? fallbackCount,
        );
    if (completion > (accumulator.bestCompletionByView.get(row.viewId) ?? 0)) {
      accumulator.bestCompletionByView.set(row.viewId, completion);
    }
  }

  for (const row of downloadRows) {
    const downloaderMeta = downloadViewerMeta?.get(row.viewerId);
    const key =
      keyByContactId.get(row.viewerId) ??
      (downloaderMeta ? viewerKey(downloaderMeta) : undefined);
    let accumulator = key ? accumulators.get(key) : undefined;
    if (!accumulator && key && downloaderMeta) {
      accumulator = createAccumulator(key, downloaderMeta);
      accumulators.set(key, accumulator);
    }
    if (!accumulator) continue;
    const downloadedAt = new Date(row.lastDownloaded);
    if (
      !Number.isNaN(downloadedAt.getTime()) &&
      (!accumulator.lastDownloaded || downloadedAt > accumulator.lastDownloaded)
    ) {
      accumulator.lastDownloaded = downloadedAt;
    }
  }

  const viewers: EngagedViewer[] = [...accumulators.values()]
    .map((accumulator): EngagedViewer => {
      const completions = [...accumulator.bestCompletionByView.values()];
      const avgViewedPercent =
        completions.length > 0
          ? completions.reduce((sum, value) => sum + value, 0) /
            completions.length
          : 0;
      return {
        viewerId: accumulator.viewerId,
        viewerName: accumulator.viewerName,
        viewerEmail: accumulator.viewerEmail,
        isInternal: accumulator.isInternal,
        isEmailVerified: accumulator.isEmailVerified,
        views: accumulator.viewIds.size,
        avgViewedPercent: Math.round(avgViewedPercent * 10) / 10,
        timeSpentSeconds: Math.round(accumulator.totalDurationMs / 1000),
        lastViewed: accumulator.lastViewed,
        lastDownloaded: accumulator.lastDownloaded,
      };
    })
    .toSorted(
      (a, b) => b.views - a.views || b.timeSpentSeconds - a.timeSpentSeconds,
    );

  return viewers;
}
