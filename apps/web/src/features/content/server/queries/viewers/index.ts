import "server-only";

import {
  asc,
  db,
  desc,
  eq,
  exists,
  ilike,
  isNotNull,
  isNull,
  sql,
  type SQL,
} from "@hvelv/db";
import { View, Viewer as ViewerTable } from "@hvelv/db/schema";
import {
  boundedPage,
  boundedPageCount,
  MAX_PER_PAGE,
  PAGE_MAX_OFFSET,
} from "@hvelv/shared/api/pagination";
import {
  clampListPerPage,
  escapeLikePattern,
} from "@hvelv/shared/lib/listParams";

import { appendJsonTagAnyOfSql } from "@/features/content/server/queries/tags/jsonTagWhere";
import type { CreatedAtFilterOptions } from "@/features/content/shared/tables/params/tableParams.ts";
import { keysetCondition, type CursorPosition } from "@/lib/api/cursorPage";
import { andAll, orAll } from "@/lib/db/sqlPredicates";
import { tryParseColumnSortParam } from "@/lib/parsers/columnSortParam";
import { isUuid } from "@/lib/utils/isUuid";
import { parseTagIdsFromJson } from "@/lib/utils/misc/jsonMetadata";

import {
  accessibleLastActivitySql,
  accessibleUploadCountSql,
  accessibleViewCountSql,
  accessibleViewSql,
  isRestrictedViewerScope,
  loadAccessibleAggregates,
  viewerActivitySql,
  type ViewerAccessScope,
} from "./viewerAccess";

// Callers read a viewer's access scope through this module's public surface.
export { isRestrictedViewerScope, loadAccessibleAggregates };

export interface Viewer {
  id: string;
  email: string;
  verified: boolean;
  invitedAt: Date | null;
  isInternal: boolean;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
  _count: {
    views: number;
    uploads: number;
  };
  lastActivity: Date | null;
  lastViewerName: string | null;
  tagIds: string[];
}

interface ViewersOptions {
  organizationId: string;
  callerUserId?: string | undefined;
  callerMemberRole?: string | undefined;
  callerScope?: "ALL" | "SHARED" | undefined;
  isArchived?: boolean | undefined;
  page?: number | undefined;
  perPage?: number | undefined;
  sort?: string | undefined;
  search?: string | undefined;
  tagIds?: string[] | undefined;
  lastActivity?: CreatedAtFilterOptions | undefined;
  verifiedOnly?: boolean | undefined;
  downloadedOnly?: boolean | undefined;
  invited?: "yes" | "no" | undefined;
  internal?: "yes" | "no" | undefined;
  roomId?: string | undefined;
  /** Keyset window (v1): `take` rows after `after` in the scan order, no count. */
  take?: number | undefined;
  after?: CursorPosition | undefined;
  /** Backward window: rows strictly before this position in the flipped scan. */
  before?: CursorPosition | undefined;
  order?: "asc" | "desc" | undefined;
  /** Deep-offset ceiling for bounded export reads (default PAGE_MAX_OFFSET). */
  offsetCap?: number | undefined;
  /** Skip the count scan on follow pages of a paged export; default true. */
  includeTotal?: boolean | undefined;
  /** One bounded snapshot for exports: matching ids in sort order, hydrated in
   *  chunks. No offset walk and no count, so deep pages cost one sort. */
  scanLimit?: number | undefined;
}

export interface Viewers {
  viewers: Viewer[];
  total: number;
  pageCount: number;
  servedPage: number;
  /** A scan hit its limit; `total` is then a lower bound. */
  truncated?: boolean | undefined;
}

/** Ids hydrated per round in a snapshot scan (bounds the IN list and aggregates). */
const VIEWER_HYDRATE_CHUNK = 1_000;

function buildViewerWhere(params: ViewersOptions): SQL {
  const {
    organizationId,
    isArchived = false,
    search,
    tagIds,
    lastActivity,
    verifiedOnly = false,
    downloadedOnly = false,
    invited,
    internal,
    roomId,
  } = params;

  const scope: ViewerAccessScope = {
    organizationId,
    callerUserId: params.callerUserId,
    callerMemberRole: params.callerMemberRole,
    callerScope: params.callerScope,
  };
  const restricted = isRestrictedViewerScope(scope);

  const conds: SQL[] = [
    eq(ViewerTable.organizationId, organizationId),
    eq(ViewerTable.isArchived, isArchived),
  ];

  if (restricted) {
    conds.push(viewerActivitySql(scope));
  }

  if (verifiedOnly) {
    conds.push(eq(ViewerTable.verified, true));
  }

  if (downloadedOnly) {
    conds.push(
      exists(
        db
          .select({ one: sql`1` })
          .from(View)
          .where(
            andAll(
              eq(View.viewerId, ViewerTable.id),
              isNotNull(View.downloadedAt),
              restricted
                ? accessibleViewSql(scope, sql`"View"`)
                : eq(View.isArchived, false),
            ),
          ),
      ),
    );
  }

  if (invited === "yes") {
    conds.push(isNotNull(ViewerTable.invitedAt));
  } else if (invited === "no") {
    conds.push(isNull(ViewerTable.invitedAt));
  }

  if (internal === "yes") {
    conds.push(eq(ViewerTable.isInternal, true));
  } else if (internal === "no") {
    conds.push(eq(ViewerTable.isInternal, false));
  }

  const visitedRoomId = roomId?.trim();
  if (visitedRoomId && !isUuid(visitedRoomId)) {
    conds.push(sql`false`);
  } else if (visitedRoomId) {
    conds.push(
      exists(
        db
          .select({ one: sql`1` })
          .from(View)
          .where(
            andAll(
              eq(View.viewerId, ViewerTable.id),
              eq(View.dataRoomId, visitedRoomId),
              restricted
                ? accessibleViewSql(scope, sql`"View"`)
                : eq(View.isArchived, false),
            ),
          ),
      ),
    );
  }

  appendJsonTagAnyOfSql(conds, ViewerTable.tags, tagIds);

  const lastActivityColumn: SQL = restricted
    ? accessibleLastActivitySql(scope)
    : sql`${ViewerTable.lastViewedAt}`;
  if (lastActivity?.createdFrom) {
    conds.push(sql`${lastActivityColumn} >= ${lastActivity.createdFrom}`);
  }
  if (lastActivity?.createdToExclusive) {
    conds.push(sql`${lastActivityColumn} < ${lastActivity.createdToExclusive}`);
  }

  if (search?.trim()) {
    const searchTerm = escapeLikePattern(search.trim());
    conds.push(
      orAll(
        ilike(ViewerTable.email, `%${searchTerm}%`),
        exists(
          db
            .select({ one: sql`1` })
            .from(View)
            .where(
              andAll(
                eq(View.viewerId, ViewerTable.id),
                ilike(View.viewerName, `%${searchTerm}%`),
                ...(restricted ? [accessibleViewSql(scope, sql`"View"`)] : []),
              ),
            ),
        ),
      ),
    );
  }

  const keysetPosition = params.after ?? params.before;
  if (keysetPosition) {
    conds.push(
      keysetCondition(
        ViewerTable.createdAt,
        ViewerTable.id,
        keysetPosition,
        params.order ?? "desc",
      ),
    );
  }
  return andAll(...conds);
}

function buildViewerOrderBy(
  sort: string | undefined,
  scope: ViewerAccessScope,
): SQL[] {
  const restricted = isRestrictedViewerScope(scope);
  const lastActivityColumn = restricted
    ? accessibleLastActivitySql(scope)
    : ViewerTable.lastViewedAt;
  const fallback = [
    sql`${lastActivityColumn} desc nulls last`,
    desc(ViewerTable.createdAt),
    desc(ViewerTable.id),
  ];
  const sortItems = sort ? tryParseColumnSortParam(sort) : undefined;
  if (!sortItems || sortItems.length === 0) return fallback;

  const parts: SQL[] = [];
  for (const sortItem of sortItems) {
    const dir = sortItem.desc ? desc : asc;
    switch (sortItem.id) {
      case "name":
      case "email":
        // Contacts "Name" column is email-primary identity (display name comes from last visit).
        parts.push(dir(sql`lower(${ViewerTable.email})`));
        break;
      case "createdAt":
        parts.push(dir(ViewerTable.createdAt));
        break;
      case "views":
        parts.push(
          dir(
            restricted ? accessibleViewCountSql(scope) : ViewerTable.viewsCount,
          ),
        );
        break;
      case "uploads":
        parts.push(
          dir(
            restricted
              ? accessibleUploadCountSql(scope)
              : ViewerTable.uploadsCount,
          ),
        );
        break;
      case "lastActivity":
        parts.push(
          sortItem.desc
            ? sql`${lastActivityColumn} desc nulls last`
            : sql`${lastActivityColumn} asc nulls first`,
        );
        break;
      default:
        break;
    }
  }
  // Single-key createdAt scans (v1 keysets) need a direction-symmetric
  // tie-break, or the cursor condition skips same-timestamp rows.
  const keysetScan =
    sortItems.length === 1 && sortItems[0]?.id === "createdAt"
      ? sortItems[0].desc
        ? [desc(ViewerTable.createdAt), desc(ViewerTable.id)]
        : [asc(ViewerTable.createdAt), asc(ViewerTable.id)]
      : [desc(ViewerTable.createdAt), desc(ViewerTable.id)];
  return parts.length > 0 ? [...parts, ...keysetScan] : fallback;
}

type ViewerRow = {
  id: string;
  email: string;
  verified: boolean;
  invitedAt: Date | null;
  isInternal: boolean;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
  tags: unknown;
  viewsCount: number;
  uploadsCount: number;
  lastViewedAt: Date | null;
  Views?: Array<{
    id: string;
    viewedAt: Date;
    viewerName: string | null;
  }>;
  lastActivity?: Date | null;
  lastViewerName?: string | null;
};

async function fetchViewerRows(options: {
  where: SQL;
  offset?: number | undefined;
  offsetCap?: number | undefined;
  limit?: number | undefined;
  sort?: string | undefined;
  organizationId: string;
  callerUserId?: string | undefined;
  callerMemberRole?: string | undefined;
  callerScope?: "ALL" | "SHARED" | undefined;
}): Promise<ViewerRow[]> {
  const scope: ViewerAccessScope = {
    organizationId: options.organizationId,
    callerUserId: options.callerUserId,
    callerMemberRole: options.callerMemberRole,
    callerScope: options.callerScope,
  };

  let idQuery = db
    .select({ id: ViewerTable.id })
    .from(ViewerTable)
    .where(options.where)
    .orderBy(...buildViewerOrderBy(options.sort, scope))
    .$dynamic();
  // Sink-side bound: callers pass windows, but the fetcher never trusts them.
  if (options.offset !== undefined) {
    idQuery = idQuery.offset(
      Math.min(
        options.offsetCap ?? PAGE_MAX_OFFSET,
        Math.max(0, Math.floor(options.offset) || 0),
      ),
    );
  }
  if (options.limit !== undefined) {
    idQuery = idQuery.limit(
      clampListPerPage(options.limit, {
        defaultPerPage: 25,
        maxPerPage: 101,
      }),
    );
  }

  const idRows = await idQuery;
  const ids = idRows.map((idRow) => idRow.id);
  return hydrateViewerRows(ids, options);
}

/** Rows for `ids`, in the ids' order, with the aggregates the caller may see. */
async function hydrateViewerRows(
  ids: string[],
  options: {
    organizationId: string;
    callerUserId?: string | undefined;
    callerMemberRole?: string | undefined;
    callerScope?: "ALL" | "SHARED" | undefined;
  },
): Promise<ViewerRow[]> {
  if (ids.length === 0) return [];
  const scope: ViewerAccessScope = {
    organizationId: options.organizationId,
    callerUserId: options.callerUserId,
    callerMemberRole: options.callerMemberRole,
    callerScope: options.callerScope,
  };
  const restricted = isRestrictedViewerScope(scope);

  const rows = (await db.query.Viewer.findMany({
    columns: {
      id: true,
      email: true,
      verified: true,
      invitedAt: true,
      isInternal: true,
      isArchived: true,
      createdAt: true,
      updatedAt: true,
      tags: true,
      viewsCount: true,
      uploadsCount: true,
      lastViewedAt: true,
    },
    where: { id: { in: ids } },
    ...(restricted
      ? {}
      : {
          with: {
            Views: {
              columns: {
                id: true,
                viewedAt: true,
                viewerName: true,
              },
              where: { isArchived: false },
              orderBy: { viewedAt: "desc" },
              limit: 1,
            },
          },
        }),
  })) as ViewerRow[];

  const byId = new Map(rows.map((row) => [row.id, row]));
  const aggregates = await loadAccessibleAggregates(
    options.organizationId,
    ids,
    options.callerUserId,
    options.callerMemberRole,
    options.callerScope,
  );
  return ids.flatMap((id) => {
    const row = byId.get(id);
    if (!row) return [];
    const aggregate = aggregates.get(id);
    if (!aggregate || !options.callerUserId) return [row];
    if (restricted) {
      return [
        {
          ...row,
          viewsCount: aggregate.views,
          uploadsCount: aggregate.uploads,
          lastViewedAt: aggregate.lastActivity,
          lastActivity: aggregate.lastActivity,
          lastViewerName: aggregate.lastViewerName,
        },
      ];
    }
    return [
      {
        ...row,
        viewsCount: aggregate.views,
        uploadsCount: aggregate.uploads,
        lastViewedAt: aggregate.lastActivity ?? row.lastViewedAt,
      },
    ];
  });
}

function mapViewerRow(viewer: ViewerRow): Viewer {
  return {
    id: viewer.id,
    email: viewer.email,
    verified: viewer.verified,
    invitedAt: viewer.invitedAt,
    isInternal: viewer.isInternal,
    isArchived: viewer.isArchived,
    createdAt: viewer.createdAt,
    updatedAt: viewer.updatedAt,
    _count: {
      views: viewer.viewsCount,
      uploads: viewer.uploadsCount,
    },
    lastActivity:
      viewer.lastActivity ??
      viewer.lastViewedAt ??
      viewer.Views?.[0]?.viewedAt ??
      null,
    lastViewerName:
      viewer.lastViewerName !== undefined
        ? viewer.lastViewerName
        : (viewer.Views?.[0]?.viewerName ?? null),
    tagIds: parseTagIdsFromJson(viewer.tags),
  };
}

export const getViewers = async (params: ViewersOptions): Promise<Viewers> => {
  if (params.scanLimit !== undefined) {
    const limit = Math.max(1, Math.floor(params.scanLimit));
    const scope: ViewerAccessScope = {
      organizationId: params.organizationId,
      callerUserId: params.callerUserId,
      callerMemberRole: params.callerMemberRole,
      callerScope: params.callerScope,
    };
    // One sort of the filtered set; the offset loop this replaces re-ran it
    // (plus the count) for every page.
    const idRows = await db
      .select({ id: ViewerTable.id })
      .from(ViewerTable)
      .where(buildViewerWhere(params))
      .orderBy(...buildViewerOrderBy(params.sort, scope))
      .limit(limit + 1);
    const truncated = idRows.length > limit;
    const ids = idRows.slice(0, limit).map((row) => row.id);
    const rows: ViewerRow[] = [];
    for (let i = 0; i < ids.length; i += VIEWER_HYDRATE_CHUNK) {
      rows.push(
        ...(await hydrateViewerRows(
          ids.slice(i, i + VIEWER_HYDRATE_CHUNK),
          params,
        )),
      );
    }
    return {
      viewers: rows.map(mapViewerRow),
      total: ids.length,
      pageCount: 1,
      servedPage: 1,
      truncated,
    };
  }
  if (params.take !== undefined) {
    if (params.sort) {
      // A keyset position is only meaningful in the order it was taken from.
      throw new Error("A keyset window requires the default viewer order");
    }
    const rows = await fetchViewerRows({
      where: buildViewerWhere(params),
      // v1 keysets sit on (createdAt, id), not the UI's last-activity default.
      // listV1 flips `order` for backward pages, and the scan follows it.
      sort: JSON.stringify([
        { id: "createdAt", desc: (params.order ?? "desc") === "desc" },
      ]),
      limit: params.take,
      organizationId: params.organizationId,
      callerUserId: params.callerUserId,
      callerMemberRole: params.callerMemberRole,
      callerScope: params.callerScope,
    });
    return {
      viewers: rows.map(mapViewerRow),
      total: rows.length,
      pageCount: 1,
      servedPage: 1,
    };
  }
  const { page = 1, sort } = params;
  const perPage = clampListPerPage(params.perPage, {
    defaultPerPage: 10,
    maxPerPage: MAX_PER_PAGE,
  });

  const where = buildViewerWhere(params);
  const bounds = { maxOffset: params.offsetCap };
  const window = boundedPage(page, perPage, bounds);
  const servedPage = window.page;

  const includeTotal = params.includeTotal !== false;
  const [countedTotal, viewersToProcess] = await Promise.all([
    includeTotal ? db.$count(ViewerTable, where) : Promise.resolve(0),
    fetchViewerRows({
      where,
      sort,
      offset: window.offset,
      offsetCap: params.offsetCap,
      limit: window.perPage,
      organizationId: params.organizationId,
      callerUserId: params.callerUserId,
      callerMemberRole: params.callerMemberRole,
      callerScope: params.callerScope,
    }),
  ]);

  const transformedViewers = viewersToProcess.map(mapViewerRow);
  // Without the count the page itself is the only known lower bound.
  const total = includeTotal ? countedTotal : transformedViewers.length;

  const pageCount = boundedPageCount(
    Math.ceil(total / perPage),
    perPage,
    bounds,
  );

  return {
    viewers: transformedViewers,
    total,
    pageCount,
    servedPage,
  };
};
