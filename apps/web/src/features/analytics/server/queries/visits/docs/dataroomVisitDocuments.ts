import "server-only";

import { db, sql } from "@hvelv/db";
import { View } from "@hvelv/db/schema";
import { boundedPageCount } from "@hvelv/shared/api/pagination";
import { clampListPage } from "@hvelv/shared/lib/listParams";

import {
  computeVisitMetrics,
  fetchDocVisitMetrics,
} from "@/features/analytics/server/queries/visits/docs/multiDocViewAnalytics";
import { MAX_SESSION_TREE_DEPTH } from "@/features/analytics/shared/dataroom/params/limits.ts";
import {
  ANALYTICS_PAGE_OPTIONS,
  analyticsMaxPage,
  clampPerPage,
  listOffset,
} from "@/features/analytics/shared/dataroom/reads/analytics.ts";
import {
  buildCursorScope,
  decodeDateCursorStrict,
  nextCursorFromRow,
  requestLimit,
  slicePage,
} from "@/lib/api/scopedCursor";
import { roomSessionSql } from "@/lib/db/viewScope";
import { formatDateForTinybird } from "@/lib/utils/text/format";

export interface RoomVisitDocVisit {
  viewId: string;
  documentId: string;
  documentName: string;
  documentPageCount: number | null;
  documentType: string | null;
  documentContentType: string | null;
  documentLength: number | null;
  versionNumber: number | null;
  versionPageCount: number | null;
  sheetNames: string[] | null;
  viewDurationTotal: number;
  viewCompletionPercentage: number;
  viewedAt: Date;
  downloadedAt: Date | null;
  isDownloadOnly: boolean;
  dataRoomId: string;
}
export interface RoomVisitDocsOptions {
  dataroomId: string;
  organizationId: string;
  viewId: string;
  page?: number | undefined;
  perPage?: number | undefined;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  cursor?: string | undefined;
}

export interface RoomVisitDocs {
  visits: RoomVisitDocVisit[];
  total: number;
  pageCount: number;
  servedPage: number;
  nextCursor?: string | undefined;
}

async function listSessionDocViewIds(params: {
  sessionViewId: string;
  organizationId: string;
  dataroomId: string;
  perPage: number;
  page: number;
  cursor?: ReturnType<typeof decodeDateCursorStrict> | undefined;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
}): Promise<{ ids: string[]; total: number; hasMore: boolean }> {
  const {
    sessionViewId,
    organizationId,
    dataroomId,
    perPage,
    page,
    cursor,
    startDate,
    endDate,
  } = params;

  const viewedAtStart = startDate
    ? sql`AND v.${sql.identifier("viewedAt")} >= ${startDate}`
    : sql``;
  const viewedAtEnd = endDate
    ? sql`AND v.${sql.identifier("viewedAt")} < ${endDate}`
    : sql``;

  const parentView = await db.query.View.findFirst({
    where: {
      id: sessionViewId,
      organizationId,
      dataRoomId: dataroomId,
      isArchived: false,
      RAW: (t) => roomSessionSql(t),
    },
    columns: { id: true },
  });

  if (!parentView) {
    return { ids: [], total: 0, hasMore: false };
  }

  const limit = requestLimit(perPage);
  // One offset window for every list: a deep page cannot become an unbounded
  // offset scan.
  const offset = listOffset(page, perPage);
  const cursorTime = cursor?.sortTime ? new Date(cursor.sortTime) : undefined;
  const cursorId = cursor?.rowId;
  const keysetFilter =
    cursorTime && cursorId
      ? sql`AND (viewed_at, id) < (${cursorTime}, ${cursorId})`
      : sql``;
  const offsetClause = cursor ? sql`` : sql`OFFSET ${offset}`;

  const docViews = await db.execute<{ ids: string[]; total: number }>(sql`
    WITH RECURSIVE session_tree AS (
      SELECT ${View.id} AS id, 0 AS depth
      FROM ${View}
      WHERE ${View.id} = ${sessionViewId}
      UNION ALL
      SELECT child.${sql.identifier("id")}, st.depth + 1
      FROM ${View} child
      INNER JOIN session_tree st
        ON child.${sql.identifier("dataRoomViewId")} = st.id
      WHERE child.${sql.identifier("organizationId")} = ${organizationId}
        AND child.${sql.identifier("dataRoomId")} = ${dataroomId}
        AND child.${sql.identifier("isArchived")} = false
        AND st.depth < ${MAX_SESSION_TREE_DEPTH}
    ), doc_views AS (
      SELECT
        v.${sql.identifier("id")} AS id,
        v.${sql.identifier("viewedAt")} AS viewed_at
      FROM ${View} v
      INNER JOIN session_tree st ON v.${sql.identifier("id")} = st.id
      WHERE v.${sql.identifier("documentId")} IS NOT NULL
        ${viewedAtStart}
        ${viewedAtEnd}
    ), page_rows AS (
      SELECT id, viewed_at
      FROM doc_views
      WHERE 1 = 1
        ${keysetFilter}
      ORDER BY viewed_at DESC, id DESC
      LIMIT ${limit}
      ${offsetClause}
    )
    SELECT
      COALESCE(
        (
          SELECT array_agg(page_rows.id ORDER BY page_rows.viewed_at DESC, page_rows.id DESC)
          FROM page_rows
        ),
        ARRAY[]::uuid[]
      ) AS ids,
      (SELECT count(*)::int FROM doc_views) AS total
  `);

  const rows = docViews.rows;
  const result = rows[0];
  const allIds = result?.ids ?? [];
  const { items, hasMore } = slicePage(allIds, perPage);

  return {
    ids: items,
    total: Number(result?.total ?? 0),
    hasMore,
  };
}

export async function getRoomVisitDocs(
  params: RoomVisitDocsOptions,
): Promise<RoomVisitDocs> {
  const {
    dataroomId,
    organizationId,
    viewId,
    page: rawPage = 1,
    perPage: rawPerPage,
    startDate,
    endDate,
    cursor: rawCursor,
  } = params;

  const perPage = clampPerPage(rawPerPage);
  const page = Math.min(clampListPage(rawPage), analyticsMaxPage(perPage));
  const cursorScope = buildCursorScope("room-visit-docs", {
    organizationId,
    dataroomId,
    viewId,
    startDate,
    endDate,
  });
  const rowCursor = decodeDateCursorStrict(rawCursor, cursorScope);

  const { ids, total, hasMore } = await listSessionDocViewIds({
    sessionViewId: viewId,
    organizationId,
    dataroomId,
    perPage,
    page,
    cursor: rowCursor,
    startDate,
    endDate,
  });

  if (ids.length === 0) {
    return {
      visits: [],
      total,
      pageCount: boundedPageCount(
        Math.ceil(total / perPage),
        perPage,
        ANALYTICS_PAGE_OPTIONS,
      ),
      servedPage: page,
    };
  }

  const viewRowsUnordered = await db.query.View.findMany({
    where: { id: { in: ids }, organizationId, dataRoomId: dataroomId },
    columns: {
      id: true,
      viewedAt: true,
      documentId: true,
      downloadedAt: true,
      isDownloadOnly: true,
      dataRoomId: true,
    },
    with: {
      document: {
        columns: {
          id: true,
          name: true,
          pageCount: true,
          type: true,
          contentType: true,
        },
      },
    },
  });

  const viewById = new Map(viewRowsUnordered.map((row) => [row.id, row]));
  const views = ids.flatMap((id) => {
    const row = viewById.get(id);
    if (!row?.documentId || !row.document) return [];
    return [
      {
        ...row,
        documentId: row.documentId,
        document: row.document,
      },
    ];
  });

  let analytics;
  try {
    analytics = await fetchDocVisitMetrics(
      views.flatMap((view) =>
        view.isDownloadOnly
          ? []
          : [
              {
                id: view.id,
                documentId: view.documentId,
                documentType: view.document.type,
                documentContentType: view.document.contentType,
              },
            ],
      ),
      {
        organizationId,
        since: startDate ? formatDateForTinybird(startDate) : undefined,
        until: endDate ? formatDateForTinybird(endDate) : undefined,
      },
    );
  } catch (error) {
    console.error(
      "Failed to get dataroom visit document analytics from Tinybird:",
      error,
    );
    throw error;
  }

  const {
    durationMap,
    viewVersions,
    mediaFlagMap,
    versionPages,
    versionLengths,
    versionSheets,
  } = analytics;

  const visits: RoomVisitDocVisit[] = views.map((view) => {
    const metrics = computeVisitMetrics({
      isDownloadOnly: view.isDownloadOnly,
      isMedia: mediaFlagMap.get(view.id) ?? false,
      tinybirdData: view.isDownloadOnly ? undefined : durationMap.get(view.id),
      versionNumber: viewVersions.get(view.id) ?? null,
      documentId: view.documentId,
      documentType: view.document.type,
      documentContentType: view.document.contentType,
      documentPageCount: view.document.pageCount,
      versionPages,
      versionLengths,
      versionSheets,
    });

    return {
      viewId: view.id,
      documentId: view.documentId,
      documentName: view.document.name,
      documentPageCount: view.document.pageCount,
      documentType: view.document.type,
      documentContentType: view.document.contentType,
      documentLength: metrics.documentLength,
      versionNumber: metrics.versionNumber,
      versionPageCount: metrics.versionPageCount,
      sheetNames: metrics.sheetNames,
      viewDurationTotal: metrics.viewDurationTotal,
      viewCompletionPercentage: metrics.viewCompletionPercentage,
      viewedAt: view.viewedAt,
      downloadedAt: view.downloadedAt ?? null,
      isDownloadOnly: view.isDownloadOnly,
      dataRoomId: view.dataRoomId ?? dataroomId,
    };
  });

  const lastExaminedId = ids.at(-1);
  const lastExaminedRow = lastExaminedId
    ? viewById.get(lastExaminedId)
    : undefined;
  const lastVisit = visits.at(-1);
  const cursorRow = lastExaminedRow
    ? {
        sortTime: new Date(lastExaminedRow.viewedAt).toISOString(),
        rowId: lastExaminedRow.id,
      }
    : lastVisit
      ? {
          sortTime: new Date(lastVisit.viewedAt).toISOString(),
          rowId: lastVisit.viewId,
        }
      : undefined;
  const nextCursor = nextCursorFromRow(cursorRow, hasMore, cursorScope);
  return {
    visits,
    total,
    pageCount: boundedPageCount(
      Math.ceil(total / perPage),
      perPage,
      ANALYTICS_PAGE_OPTIONS,
    ),
    servedPage: page,
    ...(nextCursor ? { nextCursor } : {}),
  };
}
