import "server-only";

import { db } from "@hvelv/db";
import { boundedPageCount } from "@hvelv/shared/api/pagination";
import { clampListPage, paginateList } from "@hvelv/shared/lib/listParams";

import {
  mostVisitedCacheKey,
  readMostVisitedBase,
  writeMostVisitedBase,
  type MostVisitedBase,
} from "@/features/analytics/server/queries/visits/docs/mostVisitedCache";
import { runPipe } from "@/features/analytics/server/utils/analyticsHelpers";
import {
  ANALYTICS_PAGE_OPTIONS,
  clampPerPage,
  filterMostVisitedByName,
  sortMostVisited,
  type MostVisitedListOptions,
} from "@/features/analytics/shared/dataroom/reads/analytics.ts";
import { getDocumentTypeFlags } from "@/features/analytics/shared/utils/analytics.ts";
import { capExportRows, EXPORT_MAX_ROWS } from "@/features/content";
import { chunkArray, mapWithConcurrency } from "@/lib/async/mapWithConcurrency";
import {
  dataroomMostVisitedPipe,
  dataroomOverviewMetricsPipe,
  getDataroomDocPageVisits,
  getDataroomDocVideoVisits,
  getDataroomDownloads,
} from "@/lib/tinybird/pipes";
import { singleflight } from "@/lib/utils/async/singleflight";
import { formatDateForTinybird } from "@/lib/utils/text/format";

/** How many document ids one lookup statement carries. */
const DOCUMENT_LOOKUP_CHUNK_SIZE = 500;

export interface MostVisitedDocument {
  documentId: string;
  documentName: string;
  documentType: string | null;
  documentContentType: string | null;
  views: number;
  visitors: number;
  downloads: number;
  /** Milliseconds; transports convert to seconds at their boundary. */
  timeSpentTotalMs: number;
  /** Milliseconds; transports convert to seconds at their boundary. */
  timeSpentAverageMs: number;
  lastViewed: Date | null;
}

export type MostVisitedQuery = {
  dataroomId: string;
  organizationId: string;
  groupId?: string | undefined;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  maxRows?: number | undefined;
} & MostVisitedListOptions;

export interface MostVisited {
  documents: MostVisitedDocument[];
  total: number;
  pageCount: number;
  totalUniqueVisitors: number;
  totalViews: number;
  totalDownloads: number;
  totalTimeSpentSeconds: number;
}

type DocumentView = {
  views: number;
  visitorCount: number;
  lastViewed: Date | null;
};

export async function getMostVisitedDocuments(
  query: MostVisitedQuery,
): Promise<MostVisited> {
  const { dataroomId, organizationId, groupId } = query;
  const startDate = query.startDate;
  const endDate = query.endDate;
  const scope = { dataroomId, organizationId, groupId, startDate, endDate };
  const cacheKey = mostVisitedCacheKey(scope);

  const base = await singleflight(`mostVisitedBase:${cacheKey}`, async () => {
    const cached = await readMostVisitedBase(cacheKey);
    if (cached) return cached;
    const computed = await computeMostVisitedBase(scope);
    if (computed.documents.length > 0) {
      await writeMostVisitedBase(cacheKey, computed);
    }
    return computed;
  });

  const sortId = query.sortId ?? "views";
  const sortDesc = query.sortDesc ?? true;
  const filtered = filterMostVisitedByName(base.documents, query.documentName);
  const sorted = sortMostVisited(filtered, sortId, sortDesc);

  const summary = {
    totalUniqueVisitors: base.totalUniqueVisitors,
    totalViews: base.totalViews,
    totalDownloads: base.totalDownloads,
    totalTimeSpentSeconds: base.totalTimeSpentSeconds,
  };

  if (query.maxRows != null) {
    const { items } = capExportRows(
      sorted,
      query.maxRows > 0 ? query.maxRows : EXPORT_MAX_ROWS,
    );
    return {
      documents: items,
      total: sorted.length,
      pageCount: 1,
      ...summary,
    };
  }

  const page = clampListPage(query.page);
  const perPage = clampPerPage(query.perPage);
  const {
    items: pageItems,
    total,
    pageCount,
  } = paginateList(sorted, page, perPage, ANALYTICS_PAGE_OPTIONS);

  return {
    documents: pageItems,
    total,
    pageCount: boundedPageCount(pageCount, perPage, ANALYTICS_PAGE_OPTIONS),
    ...summary,
  };
}

type MostVisitedScope = Pick<
  MostVisitedQuery,
  "dataroomId" | "organizationId" | "groupId" | "startDate" | "endDate"
>;

async function computeMostVisitedBase(
  scope: MostVisitedScope,
): Promise<MostVisitedBase> {
  const { dataroomId, organizationId, groupId, startDate, endDate } = scope;

  const tinybirdStart = startDate
    ? formatDateForTinybird(startDate)
    : undefined;
  const tinybirdEnd = endDate ? formatDateForTinybird(endDate) : undefined;

  const tinybirdScope = {
    organizationId,
    dataroomId,
    ...(tinybirdStart && { start: tinybirdStart }),
    ...(tinybirdEnd && { end: tinybirdEnd }),
    ...(groupId && { groupId }),
  };

  const mostVisitedPipe = dataroomMostVisitedPipe;
  const overviewPipe = dataroomOverviewMetricsPipe;

  const pageTimeScope = {
    organizationId,
    dataroomId,
    ...(groupId && { groupId }),
    ...(tinybirdStart && { start: tinybirdStart }),
    ...(tinybirdEnd && { end: tinybirdEnd }),
  };

  const pipeResults = await Promise.all([
    runPipe("dataroomMostVisited", mostVisitedPipe(tinybirdScope)),
    runPipe(
      "dataroomDownloads",
      getDataroomDownloads({
        organizationId,
        dataroomId,
        ...(groupId && { groupId }),
        ...(tinybirdStart && { start: tinybirdStart }),
        ...(tinybirdEnd && { end: tinybirdEnd }),
      }),
    ),
    runPipe("dataroomOverviewMetrics", overviewPipe(tinybirdScope)),
    runPipe("dataroomDocPageVisits", getDataroomDocPageVisits(pageTimeScope)),
    runPipe("dataroomDocVideoVisits", getDataroomDocVideoVisits(pageTimeScope)),
  ]);
  const [
    documentViewRows,
    downloadRows,
    overviewRows,
    pageTimeRows,
    videoTimeRows,
  ] = pipeResults;

  const documentViewMap = new Map<string, DocumentView>();

  for (const row of documentViewRows.data) {
    documentViewMap.set(row.documentId, {
      views: row.views,
      visitorCount: row.visitors,
      lastViewed: row.lastViewed ? new Date(row.lastViewed) : null,
    });
  }

  const downloadCounts = new Map<string, number>();

  for (const row of downloadRows.data) {
    downloadCounts.set(row.documentId, row.downloads);
  }

  // Every document viewed or downloaded in the room: a set bounded by the
  // room's contents, so it is ranked, filtered and sorted whole.
  const activityDocumentIds = Array.from(
    new Set([...documentViewMap.keys(), ...downloadCounts.keys()]),
  );

  if (activityDocumentIds.length === 0) {
    return {
      documents: [],
      totalUniqueVisitors: 0,
      totalViews: 0,
      totalDownloads: 0,
      totalTimeSpentSeconds: 0,
    };
  }

  // The id list is chunked: one statement with two thousand ids is a statement the
  // planner has to work hard on, and the work does not scale with the answer.
  const documentRecords = (
    await mapWithConcurrency(
      chunkArray(activityDocumentIds, DOCUMENT_LOOKUP_CHUNK_SIZE),
      4,
      (documentIds) =>
        db.query.document.findMany({
          where: {
            id: { in: documentIds },
            organizationId,
            status: "active",
            isArchived: false,
          },
          columns: { id: true, name: true, type: true, contentType: true },
        }),
    )
  ).flat();

  const documentMeta = new Map(
    documentRecords.map((documentRecord) => [
      documentRecord.id,
      documentRecord,
    ]),
  );

  const lastViewedMap = new Map<string, Date | null>(
    Array.from(documentViewMap.entries()).map(([documentId, documentView]) => [
      documentId,
      documentView.lastViewed,
    ]),
  );

  const pageTimeMap = new Map<string, { total: number; average: number }>();
  const videoTimeMap = new Map<string, { total: number; average: number }>();

  for (const row of pageTimeRows.data) {
    pageTimeMap.set(row.documentId, {
      total: row.sumDuration,
      average: row.views > 0 ? row.sumDuration / row.views : 0,
    });
  }

  for (const row of videoTimeRows.data) {
    videoTimeMap.set(row.documentId, {
      total: row.uniqueDuration,
      average: row.views > 0 ? row.uniqueDuration / row.views : 0,
    });
  }

  // Room-level KPIs from the overview pipe (deduplicated visitors, include archived and deleted docs). The
  // rows below are active-docs only, so list totals can be lower — the room totals here are not.
  const overview = overviewRows.data[0];
  const totalUniqueVisitors = overview?.uniqueViewers ?? 0;
  const totalViews = overview?.documentsViewed ?? 0;
  const totalDownloads = overview?.downloads ?? 0;

  const documents: MostVisitedDocument[] = activityDocumentIds
    .map((documentId) => {
      const documentView = documentViewMap.get(documentId);
      const documentRecord = documentMeta.get(documentId);
      if (!documentRecord) return null;

      const isMedia = getDocumentTypeFlags(
        documentRecord.type,
        documentRecord.contentType,
      ).isAudioOrVideo;
      const timeSpent = isMedia
        ? (videoTimeMap.get(documentId) ?? { total: 0, average: 0 })
        : (pageTimeMap.get(documentId) ?? { total: 0, average: 0 });

      const hasViews = documentView !== undefined && documentView.views > 0;
      const lastViewed =
        lastViewedMap.get(documentId) ?? documentView?.lastViewed ?? null;

      return {
        documentId,
        documentName: documentRecord.name,
        documentType: documentRecord.type,
        documentContentType: documentRecord.contentType,
        views: documentView?.views ?? 0,
        visitors: documentView?.visitorCount ?? 0,
        downloads: downloadCounts.get(documentId) || 0,
        timeSpentTotalMs: hasViews ? timeSpent.total : 0,
        timeSpentAverageMs: hasViews ? timeSpent.average : 0,
        lastViewed,
      };
    })
    .filter((row): row is MostVisitedDocument => row !== null);

  // Room-level, like the KPIs above it — not a sum over the capped list.
  // Pick each doc's map by type (same selection as rows) so a doc present in
  // both pipes never double-counts.
  const totalTimeSpentSeconds =
    [...new Set([...pageTimeMap.keys(), ...videoTimeMap.keys()])].reduce(
      (sum, documentId) => {
        const record = documentMeta.get(documentId);
        const isMedia = record
          ? getDocumentTypeFlags(record.type, record.contentType).isAudioOrVideo
          : false;
        const entry = record
          ? isMedia
            ? videoTimeMap.get(documentId)
            : pageTimeMap.get(documentId)
          : (pageTimeMap.get(documentId) ?? videoTimeMap.get(documentId));
        return sum + (entry?.total ?? 0);
      },
      0,
    ) / 1000;

  return {
    documents,
    totalUniqueVisitors,
    totalViews,
    totalDownloads,
    totalTimeSpentSeconds,
  };
}
