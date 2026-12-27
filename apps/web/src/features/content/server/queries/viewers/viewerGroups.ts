import "server-only";

import {
  count,
  db,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  notInArray,
  or,
  type SQL,
} from "@hvelv/db";
import {
  Link,
  ViewerGroupMembership,
  ViewerGroup as ViewerGroupTable,
} from "@hvelv/db/schema";
import { boundedPage } from "@hvelv/shared/api/pagination";
import { clampListPerPage } from "@hvelv/shared/lib/listParams";

import { appendJsonTagAnyOfSql } from "@/features/content/server/queries/tags/jsonTagWhere";
import { keysetCondition, type CursorPosition } from "@/lib/api/cursorPage";
import { andAll } from "@/lib/db/sqlPredicates";
import { parseTagIdsFromJson } from "@/lib/utils/misc/jsonMetadata";

interface ViewerGroupsOptions {
  organizationId: string;
  dataRoomId?: string | null | undefined;
  dataRoomIds?: string[] | undefined;
  ownOnlyRoomIds?: string[] | undefined;
  /** SHARED actors: room groups in these rooms are hidden (org groups stay visible). */
  excludedRoomIds?: string[] | undefined;
  tagIds?: string[] | undefined;
  isArchived?: boolean | undefined;
  page?: number | undefined;
  perPage?: number | undefined;
  /** Keyset window (v1): read `take` rows after `after`, without a count. */
  take?: number | undefined;
  after?: CursorPosition | undefined;
}

interface ViewerGroup {
  id: string;
  name: string;
  description: string | null;
  allowForEveryone: boolean;
  enableAllowList: boolean;
  allowList: string[] | null;
  dataRoomId: string | null;
  organizationId: string;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  tagIds: string[];
  _count: {
    memberships: number;
    links: number;
  };
}

export interface ViewerGroups {
  groups: ViewerGroup[];
  total: number;
}

function viewerGroupsWhere(params: ViewerGroupsOptions): SQL {
  const tagConds: SQL[] = [];
  appendJsonTagAnyOfSql(tagConds, ViewerGroupTable.tags, params.tagIds);

  const roomFilter =
    params.dataRoomId === undefined
      ? params.ownOnlyRoomIds
        ? or(
            isNull(ViewerGroupTable.dataRoomId),
            params.ownOnlyRoomIds.length > 0
              ? inArray(ViewerGroupTable.dataRoomId, params.ownOnlyRoomIds)
              : isNull(ViewerGroupTable.dataRoomId),
          )
        : params.dataRoomIds && params.dataRoomIds.length > 0
          ? inArray(ViewerGroupTable.dataRoomId, params.dataRoomIds)
          : params.excludedRoomIds && params.excludedRoomIds.length > 0
            ? or(
                isNull(ViewerGroupTable.dataRoomId),
                notInArray(ViewerGroupTable.dataRoomId, params.excludedRoomIds),
              )
            : undefined
      : params.dataRoomId
        ? eq(ViewerGroupTable.dataRoomId, params.dataRoomId)
        : isNull(ViewerGroupTable.dataRoomId);

  return andAll(
    eq(ViewerGroupTable.organizationId, params.organizationId),
    // Optional room scope: absent means org-wide listing, never an
    // accidental unscoped read — organizationId above always applies.
    ...(roomFilter ? [roomFilter] : []),
    params.isArchived
      ? isNotNull(ViewerGroupTable.archivedAt)
      : isNull(ViewerGroupTable.archivedAt),
    ...tagConds,
    ...(params.after
      ? [
          keysetCondition(
            ViewerGroupTable.createdAt,
            ViewerGroupTable.id,
            params.after,
            "desc",
          ),
        ]
      : []),
  );
}

export async function getViewerGroups(
  params: ViewerGroupsOptions,
): Promise<ViewerGroups> {
  const where = viewerGroupsWhere(params);
  const page = params.page;
  const perPage = params.perPage;
  const paginated = page !== undefined && perPage !== undefined;
  const clampedPerPage = clampListPerPage(perPage, {
    defaultPerPage: 25,
    maxPerPage: 100,
  });
  const window =
    page !== undefined && perPage !== undefined
      ? boundedPage(page, clampedPerPage)
      : undefined;

  let listQuery = db
    .select({
      id: ViewerGroupTable.id,
      name: ViewerGroupTable.name,
      description: ViewerGroupTable.description,
      allowForEveryone: ViewerGroupTable.allowForEveryone,
      enableAllowList: ViewerGroupTable.enableAllowList,
      allowList: ViewerGroupTable.allowList,
      dataRoomId: ViewerGroupTable.dataRoomId,
      organizationId: ViewerGroupTable.organizationId,
      tags: ViewerGroupTable.tags,
      archivedAt: ViewerGroupTable.archivedAt,
      createdAt: ViewerGroupTable.createdAt,
      updatedAt: ViewerGroupTable.updatedAt,
    })
    .from(ViewerGroupTable)
    .where(where)
    .orderBy(desc(ViewerGroupTable.createdAt), desc(ViewerGroupTable.id))
    .$dynamic();

  if (params.take !== undefined) {
    listQuery = listQuery.limit(
      clampListPerPage(params.take, { defaultPerPage: 25, maxPerPage: 101 }),
    );
  } else if (window) {
    listQuery = listQuery.limit(window.perPage).offset(window.offset);
  }

  const [rows, total] =
    paginated && params.take === undefined
      ? await Promise.all([listQuery, db.$count(ViewerGroupTable, where)])
      : await listQuery.then((result) => [result, result.length] as const);

  const ids = rows.map((row) => row.id);
  if (ids.length === 0) {
    return { groups: [], total };
  }

  const [membershipRows, linkRows] = await Promise.all([
    db
      .select({
        groupId: ViewerGroupMembership.groupId,
        n: count(),
      })
      .from(ViewerGroupMembership)
      .where(inArray(ViewerGroupMembership.groupId, ids))
      .groupBy(ViewerGroupMembership.groupId),
    db
      .select({
        groupId: Link.groupId,
        n: count(),
      })
      .from(Link)
      .where(inArray(Link.groupId, ids))
      .groupBy(Link.groupId),
  ]);

  const membershipsById = new Map<string, number>();
  for (const row of membershipRows) {
    membershipsById.set(row.groupId, row.n);
  }
  const linksById = new Map<string, number>();
  for (const row of linkRows) {
    if (row.groupId) linksById.set(row.groupId, row.n);
  }

  return {
    groups: rows.map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      allowForEveryone: row.allowForEveryone,
      enableAllowList: row.enableAllowList,
      allowList: row.allowList,
      dataRoomId: row.dataRoomId,
      organizationId: row.organizationId,
      archivedAt: row.archivedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      tagIds: parseTagIdsFromJson(row.tags),
      _count: {
        memberships: membershipsById.get(row.id) ?? 0,
        links: linksById.get(row.id) ?? 0,
      },
    })),
    total,
  };
}
