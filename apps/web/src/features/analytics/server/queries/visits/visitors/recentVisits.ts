import "server-only";

import { db } from "@hvelv/db";
import { boundedPageCount } from "@hvelv/shared/api/pagination";
import {
  clampListPage,
  normalizeOptionSearch,
  OPTION_SEARCH_LIMIT,
} from "@hvelv/shared/lib/listParams";

import { collectExportPages } from "@/features/analytics/server/queries/shared/exportPages";
import { viewFlags } from "@/features/analytics/server/queries/shared/viewFlags";
import { runPipe } from "@/features/analytics/server/utils/analyticsHelpers";
import {
  ANALYTICS_PAGE_OPTIONS,
  analyticsMaxPage,
  clampPerPage,
  listOffset,
  type RecentVisitsListOptions,
  type RecentVisitsSortId,
} from "@/features/analytics/shared/dataroom/reads/analytics.ts";
import { EXPORT_MAX_ROWS } from "@/features/content";
import { ApiError } from "@/lib/api/errors";
import {
  buildCursorScope,
  decodeCursorPayload,
  encodeCursorPayload,
} from "@/lib/api/scopedCursor";
import { getViewAgreementAcceptances } from "@/lib/db/viewAgreementAcceptance";
import {
  dataroomRecentMetricsPipe,
  dataroomRecentVisitsPipe,
  dataroomViewerFilterPipe,
  dataroomVisitsCountPipe,
} from "@/lib/tinybird/pipes";
import type { RECENT_VISITS_SORT_COLUMNS } from "@/lib/tinybird/pipes/datarooms";
import { isUuid } from "@/lib/utils/isUuid";
import { formatDateForTinybird } from "@/lib/utils/text/format";

import {
  readRecentVisits,
  recentVisitsCacheKey,
  writeRecentVisits,
} from "./recentVisitsCache";
import {
  folderPathsForDocuments,
  toVisitUpload,
  withUploadPlacement,
  type VisitUpload,
} from "./visitUploads";

export interface RecentVisit {
  viewId: string;
  viewerId: string | null;
  viewerName: string | null;
  viewerEmail: string | null;
  linkId: string | null;
  isEmailVerified: boolean;
  isInternal: boolean;
  isAgreementAccepted: boolean;
  documentsVisited: number;
  documentIds: string[];
  downloads: number;
  uploadCount: number;
  uploads: VisitUpload[];
  firstVisited: Date;
  lastVisited: Date;
}
export type RecentVisitsOptions = {
  dataroomId: string;
  organizationId: string;
  groupId?: string | undefined;
  linkId?: string | undefined;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  cursor?: string | undefined;
  asOf?: string | undefined;
  includeAggregates?: boolean | undefined;
} & RecentVisitsListOptions;
export interface RecentVisits {
  visits: RecentVisit[];
  asOf: string;
  total: number;
  pageCount: number;
  servedPage: number;
  totalDownloads: number;
  totalUploads: number;
  uniqueViewers: number;
  totalDocumentsVisited: number;
  nextCursor?: string | undefined;
}
/** Row shape of `dataroom_recent_visits__v1`, derived from the pipe contract. */
type PipeRow<TPipe extends (params: never) => Promise<{ data: unknown[] }>> =
  Awaited<ReturnType<TPipe>>["data"][number];
type TinybirdVisitRow = PipeRow<typeof dataroomRecentVisitsPipe>;
type RecentVisitCountRow = PipeRow<typeof dataroomVisitsCountPipe>;
type RecentVisitMetricsRow = PipeRow<typeof dataroomRecentMetricsPipe>;
type BaseRecentVisit = Omit<
  RecentVisit,
  | "isEmailVerified"
  | "isInternal"
  | "isAgreementAccepted"
  | "linkId"
  | "uploadCount"
  | "uploads"
>;
type SortColumn = (typeof RECENT_VISITS_SORT_COLUMNS)[number];

const SORT_COLUMN: Record<RecentVisitsSortId, SortColumn> = {
  viewer: "viewerSort",
  documentsVisited: "documentsVisited",
  downloads: "downloads",
  uploads: "uploads",
  firstVisited: "firstVisited",
  lastVisited: "lastVisited",
};

/** Date-valued sorts must parse as dates — a garbage cursor is a 400, not a 500. */
const DATE_SORT_COLUMNS: readonly SortColumn[] = [
  "firstVisited",
  "lastVisited",
];

const NUMERIC_SORT_COLUMNS: readonly SortColumn[] = [
  "documentsVisited",
  "downloads",
  "uploads",
];

/** The cursor is tagged with its sort, so another order's cursor is refused. */
function cursorTag(column: SortColumn, desc: boolean): string {
  return `${column}:${desc ? "d" : "a"}`;
}

function encodeVisitsCursor(
  scope: string,
  column: SortColumn,
  desc: boolean,
  row: TinybirdVisitRow,
  asOf: string,
): string {
  return encodeCursorPayload(
    scope,
    `${cursorTag(column, desc)}|@${asOf}|${row.sortValue}`,
    row.viewId,
  );
}

function decodeVisitsCursor(
  scope: string,
  raw: string | undefined,
  column: SortColumn,
  desc: boolean,
):
  | { cursorValue: string; cursorId: string; asOf?: string | undefined }
  | undefined {
  if (!raw) return undefined;
  const payload = decodeCursorPayload(raw);
  const tag = `${cursorTag(column, desc)}|`;
  if (
    !payload ||
    payload.scope !== scope ||
    !payload.sortTime.startsWith(tag) ||
    payload.expiresAt <= Date.now()
  ) {
    throw new ApiError({ code: "bad_request", message: "Invalid cursor" });
  }
  const rest = payload.sortTime.slice(tag.length);
  const end = rest.indexOf("|", 1);
  if (!rest.startsWith("@") || end <= 1) {
    throw new ApiError({ code: "bad_request", message: "Invalid cursor" });
  }
  const asOf = rest.slice(1, end);
  // The cursor is client-visible; an unparsable stamp would reach the pipe
  // as an invalid DateTime64 parameter and turn a bad link into a 500.
  if (!Number.isFinite(Date.parse(asOf))) {
    throw new ApiError({ code: "bad_request", message: "Invalid cursor" });
  }
  const cursorValue = rest.slice(end + 1);
  if (!cursorValue) {
    throw new ApiError({ code: "bad_request", message: "Invalid cursor" });
  }
  if (
    DATE_SORT_COLUMNS.includes(column) &&
    !Number.isFinite(Date.parse(cursorValue))
  ) {
    throw new ApiError({ code: "bad_request", message: "Invalid cursor" });
  }
  if (
    NUMERIC_SORT_COLUMNS.includes(column) &&
    !/^\d+(?:\.\d+)?$/.test(cursorValue)
  ) {
    throw new ApiError({ code: "bad_request", message: "Invalid cursor" });
  }
  if (!isUuid(payload.rowId)) {
    throw new ApiError({ code: "bad_request", message: "Invalid cursor" });
  }
  return {
    cursorValue,
    cursorId: payload.rowId,
    asOf,
  };
}

function rowToVisit(row: TinybirdVisitRow): BaseRecentVisit {
  return {
    viewId: row.viewId,
    viewerId: row.actorId !== "anonymous" ? row.actorId : null,
    viewerName: row.viewerName || null,
    viewerEmail: row.viewerEmail || null,
    documentsVisited: row.documentsVisited,
    documentIds: row.documentIds,
    downloads: row.downloads,
    firstVisited: new Date(row.firstVisited),
    lastVisited: new Date(row.lastVisited),
  };
}
type ViewMeta = {
  isEmailVerified: boolean;
  isInternal: boolean;
  viewerId: string | null;
  linkId: string | null;
  isAgreementAccepted: boolean;
  viewedAt: Date;
};
async function fetchViewMetaMap(
  organizationId: string,
  dataroomId: string,
  viewIds: string[],
): Promise<Map<string, ViewMeta>> {
  if (viewIds.length === 0) return new Map();
  const scopeViews = await db.query.View.findMany({
    where: { id: { in: viewIds }, organizationId, dataRoomId: dataroomId },
    columns: {
      id: true,
      verified: true,
      viewerId: true,
      linkId: true,
      viewedAt: true,
    },
    with: {
      Viewer: {
        columns: { verified: true, isInternal: true },
      },
    },
  });
  const agreementAcceptances = await getViewAgreementAcceptances(
    scopeViews.map((view) => view.id),
    organizationId,
  );
  return new Map(
    scopeViews.map((scopeView) => [
      scopeView.id,
      {
        ...viewFlags(scopeView, agreementAcceptances.get(scopeView.id)),
        viewerId: scopeView.viewerId,
        linkId: scopeView.linkId,
        viewedAt: scopeView.viewedAt,
      },
    ]),
  );
}
function withViewMeta(
  baseVisit: BaseRecentVisit,
  meta: ViewMeta | undefined,
  uploads: VisitUpload[],
): RecentVisit {
  return {
    ...baseVisit,
    viewerId: meta?.viewerId || baseVisit.viewerId,
    linkId: meta?.linkId ?? null,
    isEmailVerified: meta?.isEmailVerified ?? false,
    isInternal: meta?.isInternal ?? false,
    isAgreementAccepted: meta?.isAgreementAccepted ?? false,
    uploadCount: uploads.length,
    uploads,
  };
}
/** The documents each session uploaded, by the exact ids its audit events name. */
async function uploadsByView(
  organizationId: string,
  rows: TinybirdVisitRow[],
): Promise<Map<string, VisitUpload[]>> {
  const ids = [...new Set(rows.flatMap((row) => row.uploadIds))];
  const byView = new Map<string, VisitUpload[]>();
  if (ids.length === 0) return byView;
  const [docs, paths] = await Promise.all([
    db.query.document.findMany({
      columns: {
        id: true,
        name: true,
        type: true,
        contentType: true,
        createdAt: true,
      },
      where: {
        id: { in: ids },
        organizationId,
        status: "active",
        isArchived: false,
      },
    }),
    folderPathsForDocuments(organizationId, ids),
  ]);
  const byId = new Map(docs.map((doc) => [doc.id, doc]));
  for (const row of rows) {
    const uploads = row.uploadIds.flatMap((id) => {
      const doc = byId.get(id);
      return doc
        ? [
            toVisitUpload(
              withUploadPlacement(doc, paths),
              row.viewerEmail || null,
            ),
          ]
        : [];
    });
    byView.set(row.viewId, uploads);
  }
  return byView;
}
export async function getRecentVisits(
  params: RecentVisitsOptions,
): Promise<RecentVisits> {
  const { dataroomId, organizationId, groupId, linkId, startDate, endDate } =
    params;
  const column = SORT_COLUMN[params.sortId ?? "lastVisited"];
  const desc = params.sortDesc ?? true;
  const pp = clampPerPage(params.perPage);
  // Served page is capped at the offset wall the rows actually came from.
  const pg = Math.min(clampListPage(params.page), analyticsMaxPage(pp));
  const scope = {
    organizationId,
    dataroomId,
    ...(startDate && { start: formatDateForTinybird(startDate) }),
    ...(endDate && { end: formatDateForTinybird(endDate) }),
    ...(linkId && { linkId }),
    ...(groupId && { groupId }),
    ...(params.verifiedOnly && { verifiedOnly: true }),
  };
  const filters = {
    ...scope,
    ...(params.viewers?.length && { viewers: JSON.stringify(params.viewers) }),
  };
  const cursorScope = buildCursorScope("recent-visits", filters);
  const cursor = decodeVisitsCursor(cursorScope, params.cursor, column, desc);
  // Freeze the session aggregates for the whole pager. Without this, a new
  // event can move a row's sort key between pages and duplicate/skip it.
  const asOf = params.asOf ?? cursor?.asOf ?? new Date().toISOString();
  // ClickHouse DateTime64 rejects ISO-8601 with a trailing `Z`; the cursor
  // keeps ISO, the pipe gets the canonical Tinybird format.
  const sessions = { ...filters, asOf: formatDateForTinybird(new Date(asOf)) };

  const withAggregates = params.includeAggregates !== false;
  // Whole-response cache (45s): one snapshot per response, so list, total
  // and metrics can never disagree across a snapshot boundary.
  const cacheKey = recentVisitsCacheKey({
    organizationId,
    dataroomId,
    groupId,
    linkId,
    startDate,
    endDate,
    verifiedOnly: params.verifiedOnly,
    viewers: params.viewers,
    sortId: params.sortId ?? "lastVisited",
    sortDesc: desc,
    perPage: pp,
    page: pg,
    cursor: params.cursor,
    includeAggregates: withAggregates,
  });
  const cached = await readRecentVisits(cacheKey);
  if (cached) return cached;
  const [visitRows, countRows, metricsRows] = await Promise.all([
    runPipe(
      "dataroomRecentVisits",
      dataroomRecentVisitsPipe({
        ...(cursor ?? { offset: listOffset(pg, pp) }),
        ...sessions,
        sortBy: column,
        sortDesc: desc,
        limit: pp + 1,
      }),
    ),
    withAggregates
      ? runPipe("dataroomRecentVisitsCount", dataroomVisitsCountPipe(sessions))
      : Promise.resolve({ data: [] as RecentVisitCountRow[] }),
    // Metrics must use the same viewers/verified scope as the list and count.
    withAggregates
      ? runPipe(
          "dataroomRecentVisitsMetrics",
          dataroomRecentMetricsPipe(sessions),
        )
      : Promise.resolve({ data: [] as RecentVisitMetricsRow[] }),
  ]);
  const hasMore = visitRows.data.length > pp;
  const rows = hasMore ? visitRows.data.slice(0, pp) : visitRows.data;
  const last = rows.at(-1);
  const [viewMeta, uploads] = await Promise.all([
    fetchViewMetaMap(
      organizationId,
      dataroomId,
      rows.map((row) => row.viewId),
    ),
    uploadsByView(organizationId, rows),
  ]);
  const total = countRows.data[0]?.total ?? 0;
  const metrics = metricsRows.data[0];
  const result: RecentVisits = {
    asOf,
    visits: rows.map((row) =>
      withViewMeta(
        rowToVisit(row),
        viewMeta.get(row.viewId),
        uploads.get(row.viewId) ?? [],
      ),
    ),
    total,
    pageCount: boundedPageCount(
      Math.ceil(total / pp),
      pp,
      ANALYTICS_PAGE_OPTIONS,
    ),
    servedPage: pg,
    totalDownloads: metrics?.totalDownloads ?? 0,
    totalUploads: metrics?.totalUploads ?? 0,
    uniqueViewers: metrics?.uniqueViewers ?? 0,
    totalDocumentsVisited: metrics?.totalDocumentsVisited ?? 0,
    ...(hasMore && last
      ? {
          nextCursor: encodeVisitsCursor(cursorScope, column, desc, last, asOf),
        }
      : {}),
  };
  // Empty rooms are not cached: a first visit should appear immediately.
  if (result.total > 0) await writeRecentVisits(cacheKey, result);
  return result;
}

export type ViewerFilterOptions = {
  options: { value: string; label: string }[];
};

/** Filter labels matching `search`, never narrowed by selected viewers so more can be added. */
export async function getRecentVisitViewerOptions(params: {
  dataroomId: string;
  organizationId: string;
  groupId?: string | undefined;
  linkId?: string | undefined;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  verifiedOnly?: boolean | undefined;
  search?: string | undefined;
  include?: string[] | undefined;
}): Promise<ViewerFilterOptions> {
  const search = normalizeOptionSearch(params.search);
  const rows = await runPipe(
    "dataroomViewersFilterOptions",
    dataroomViewerFilterPipe({
      organizationId: params.organizationId,
      dataroomId: params.dataroomId,
      ...(params.startDate && {
        start: formatDateForTinybird(params.startDate),
      }),
      ...(params.endDate && { end: formatDateForTinybird(params.endDate) }),
      ...(params.linkId && { linkId: params.linkId }),
      ...(params.groupId && { groupId: params.groupId }),
      ...(params.verifiedOnly && { verifiedOnly: true }),
      ...(search && { search }),
      ...(params.include?.length
        ? { include: JSON.stringify(params.include) }
        : {}),
      limit: OPTION_SEARCH_LIMIT,
    }),
  );
  const seen = new Set<string>();
  return {
    options: rows.data.flatMap((row) => {
      if (seen.has(row.viewerLabel)) return [];
      seen.add(row.viewerLabel);
      return [{ value: row.viewerLabel, label: row.viewerLabel }];
    }),
  };
}

const EXPORT_PAGE = 100;

/** Matching visits in list order via keyset cursor up to the row limit; `truncated` when more exist. */
export async function exportRecentVisits(
  params: Omit<RecentVisitsOptions, "page" | "perPage" | "cursor">,
  maxRows: number,
): Promise<{ visits: RecentVisit[]; total: number; truncated: boolean }> {
  // A negative or zero cap would silently drop rows; fall back to the shared ceiling.
  const maxSafe = maxRows > 0 ? maxRows : EXPORT_MAX_ROWS;
  // The first page's snapshot pins every follow page (`asOf`), and only the
  // first page pays for the count and metrics scans.
  let asOf: string | undefined;
  const result = await collectExportPages<RecentVisit>({
    perPage: EXPORT_PAGE,
    maxRows: maxSafe,
    fetchPage: async (cursor, page) => {
      const visitsPage = await getRecentVisits({
        ...params,
        perPage: page.perPage,
        ...(cursor ? { cursor } : {}),
        ...(asOf ? { asOf, includeAggregates: false } : {}),
      });
      asOf ??= visitsPage.asOf;
      return {
        items: visitsPage.visits,
        total: visitsPage.total,
        nextCursor: visitsPage.nextCursor,
      };
    },
  });
  return {
    visits: result.items,
    total: result.total,
    truncated: result.truncated,
  };
}
