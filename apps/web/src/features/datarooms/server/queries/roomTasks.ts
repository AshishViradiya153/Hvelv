import { defined } from "@/lib/defined";

import "server-only";

import { cache } from "react";

import {
  asc,
  count,
  db,
  desc,
  eq,
  exists,
  fk,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  notExists,
  notInArray,
  relatedCount,
  sql,
  type SQL,
} from "@hvelv/db";
import {
  dataRoomBoardItem,
  dataRoomBoardItemAction,
  dataRoomBoardItemAssignee,
  dataRoomBoardItemComment,
  dataRoomBoardItemSubmission,
  User,
} from "@hvelv/db/schema";
import { boundedPage, boundedPageCount } from "@hvelv/shared/api/pagination";
import { escapeLikePattern } from "@hvelv/shared/lib/listParams";

import {
  OPEN_TASK_STATUSES,
  parseTaskActionTypesParam,
  parseTaskFilterCsv,
  taskBoxFilterParams,
  type Task,
  type TaskBoxFilter,
  type TaskBoxFilterCounts,
  type TaskRequestAttention,
  type Tasks,
  type TaskSummary,
} from "@/features/datarooms/lib";
import type {
  BoardItemActionType,
  BoardItemStatus,
} from "@/features/datarooms/schemas/board";
import { FIRM_CLOSED } from "@/features/datarooms/schemas/requests";
import { mapBoardItemAction } from "@/features/datarooms/server/mapItemAction";
import { folderDisplayLabels } from "@/features/sharing";
import { andAll, orAll } from "@/lib/db/sqlPredicates";
import { roomInOrg } from "@/lib/db/tenancy";
import { tryParseColumnSortParam } from "@/lib/parsers/columnSortParam";

function parseIsoDate(raw: string | undefined): Date | null {
  const value = raw?.trim();
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}
function buildAssigneeWhere(assignees: string[] | undefined): SQL | null {
  if (!assignees || assignees.length === 0) return null;
  return exists(
    db
      .select({ one: sql`1` })
      .from(dataRoomBoardItemAssignee)
      .where(
        andAll(
          eq(dataRoomBoardItemAssignee.itemId, dataRoomBoardItem.id),
          inArray(dataRoomBoardItemAssignee.userId, assignees),
        ),
      ),
  );
}
function buildDateRangeWhere(
  field: typeof dataRoomBoardItem.startAt | typeof dataRoomBoardItem.dueAt,
  params: {
    from?: string | undefined;
    to?: string | undefined;
  },
): SQL | null {
  const from = parseIsoDate(params.from);
  const to = parseIsoDate(params.to);
  if (!from && !to) return null;
  const conds: SQL[] = [];
  if (from) conds.push(gte(field, from));
  if (to) conds.push(lt(field, to));
  // Guarded by the early return above: at least one bound is present.
  return andAll(...conds);
}
function buildActionWhere(raw: string | undefined): SQL | null {
  const types = parseTaskActionTypesParam(raw);
  if (!types) return null;
  const includesNone = types.includes("NONE");
  const actualTypes = types.filter(
    (t): t is BoardItemActionType => t !== "NONE",
  );
  const noAction = notExists(
    db
      .select({ one: sql`1` })
      .from(dataRoomBoardItemAction)
      .where(eq(dataRoomBoardItemAction.itemId, dataRoomBoardItem.id)),
  );
  const matchingAction = (actionTypes: BoardItemActionType[]) =>
    exists(
      db
        .select({ one: sql`1` })
        .from(dataRoomBoardItemAction)
        .where(
          andAll(
            eq(dataRoomBoardItemAction.itemId, dataRoomBoardItem.id),
            inArray(dataRoomBoardItemAction.type, actionTypes),
          ),
        ),
    );
  if (includesNone && actualTypes.length > 0) {
    return orAll(noAction, matchingAction(actualTypes));
  }
  if (includesNone) {
    return noAction;
  }
  return matchingAction(actualTypes);
}
const VISIBLE_TASK_WHERE = isNull(dataRoomBoardItem.archivedAt);
function parseTaskSortField(columnId: string): string | null {
  const match = columnId.match(/^dt:(\w+):/);
  return match?.[1] ?? null;
}
// Fractional keys sort byte-wise (COLLATE "C"), matching the write path.
function orderKeySort(descending: boolean): SQL {
  return descending
    ? sql`${dataRoomBoardItem.orderIndex} collate "C" desc`
    : sql`${dataRoomBoardItem.orderIndex} collate "C" asc`;
}
function buildTaskListOrderBy(sort: string | undefined): SQL[] {
  const tie = asc(dataRoomBoardItem.id);
  const fallback = [orderKeySort(true), tie];
  const sortItems = tryParseColumnSortParam(sort);
  if (!sortItems || sortItems.length === 0) return fallback;

  const parts: SQL[] = [];
  for (const sortItem of sortItems) {
    const field = parseTaskSortField(sortItem.id);
    const direction = sortItem.desc ? desc : asc;
    switch (field) {
      case "title":
        parts.push(direction(dataRoomBoardItem.title));
        break;
      case "status":
        parts.push(direction(dataRoomBoardItem.status));
        break;
      case "startAt":
        parts.push(direction(dataRoomBoardItem.startAt));
        break;
      case "dueAt":
        parts.push(direction(dataRoomBoardItem.dueAt));
        break;
      case "comments": {
        const commentCount = db.$count(
          dataRoomBoardItemComment,
          eq(dataRoomBoardItemComment.itemId, dataRoomBoardItem.id),
        );
        parts.push(direction(commentCount));
        break;
      }
      case "assignees": {
        const firstAssigneeEmail = sql`(
          select min(${User.email})
          from ${dataRoomBoardItemAssignee}
          inner join ${User} on ${User.id} = ${dataRoomBoardItemAssignee.userId}
          where ${dataRoomBoardItemAssignee.itemId} = ${dataRoomBoardItem.id}
        )`;
        parts.push(direction(firstAssigneeEmail));
        break;
      }
      case "orderIndex":
        parts.push(orderKeySort(sortItem.desc));
        break;
      case null:
        break;
      default:
        break;
    }
  }
  return parts.length > 0 ? [...parts, tie] : fallback;
}
function buildStatusWhere(statuses: BoardItemStatus[] | undefined): SQL | null {
  if (!statuses || statuses.length === 0) return null;
  return inArray(dataRoomBoardItem.status, statuses);
}
function buildOverdueWhere(): SQL {
  // Match isDueDateElapsed: due day inclusive → overdue at start of next day.
  return defined(
    andAll(
      isNotNull(dataRoomBoardItem.dueAt),
      sql`${dataRoomBoardItem.dueAt} <= now() - interval '1 day'`,
      inArray(dataRoomBoardItem.status, [...OPEN_TASK_STATUSES]),
    ),
  );
}
function buildAwaitingReviewWhere(): SQL {
  return andAll(
    orAll(
      isNull(dataRoomBoardItem.requestStatus),
      notInArray(dataRoomBoardItem.requestStatus, [...FIRM_CLOSED]),
    ),
    // Cancelled board items aren't an action queue.
    sql`${dataRoomBoardItem.status} <> 'CANCELLED'`,
    exists(
      db
        .select({ one: sql`1` })
        .from(dataRoomBoardItemSubmission)
        .where(
          andAll(
            eq(dataRoomBoardItemSubmission.itemId, dataRoomBoardItem.id),
            eq(dataRoomBoardItemSubmission.status, "PENDING_REVIEW"),
          ),
        ),
    ),
  );
}
function buildOverdueRequestWhere(): SQL {
  return defined(
    andAll(
      orAll(
        isNull(dataRoomBoardItem.requestStatus),
        notInArray(dataRoomBoardItem.requestStatus, [...FIRM_CLOSED]),
      ),
      sql`${dataRoomBoardItem.status} <> 'CANCELLED'`,
      isNotNull(dataRoomBoardItem.dueAt),
      sql`${dataRoomBoardItem.dueAt} <= now() - interval '1 day'`,
    ),
  );
}
function buildRequestAttentionWhere(
  attention: TaskRequestAttention | undefined,
): SQL | null {
  if (!attention) return null;
  if (attention === "needs_review") return buildAwaitingReviewWhere();
  return buildOverdueRequestWhere();
}
function buildTaskFilterWhere(params: {
  statuses?: BoardItemStatus[] | undefined;
  overdue?: boolean | undefined;
}): SQL | null {
  if (params.overdue) {
    return buildOverdueWhere();
  }
  return buildStatusWhere(params.statuses);
}
function buildTaskFilterWhereFromBox(
  filter: TaskBoxFilter | undefined,
): SQL | null {
  if (!filter) return null;
  return buildTaskFilterWhere(taskBoxFilterParams(filter));
}
// Literal title match; raw SQL because ilike() takes no ESCAPE clause.
function buildTitleWhere(title: string | undefined): SQL | null {
  const query = title?.trim();
  if (!query) return null;
  return sql`${dataRoomBoardItem.title} ILIKE ${`%${escapeLikePattern(query)}%`} ESCAPE '\\'`;
}
function buildListWhere(params: {
  dataRoomId: string;
  organizationId: string;
  sectionId?: string | null | undefined;
  unsectioned?: boolean | undefined;
  filter?: TaskBoxFilter | undefined;
  attention?: TaskRequestAttention | undefined;
  title?: string | undefined;
  statuses?: BoardItemStatus[] | undefined;
  assignees?: string | undefined;
  startFrom?: string | undefined;
  startTo?: string | undefined;
  dueFrom?: string | undefined;
  dueTo?: string | undefined;
  actionTypes?: string | undefined;
  createdBy?: string | undefined;
}): SQL {
  const boxParams = params.filter
    ? taskBoxFilterParams(params.filter)
    : undefined;
  const conds: SQL[] = [
    eq(dataRoomBoardItem.dataRoomId, params.dataRoomId),
    roomInOrg(params.dataRoomId, params.organizationId),
    // Top-level board only: subtasks live in their parent's panel.
    isNull(dataRoomBoardItem.parentItemId),
    boxParams?.archivedOnly
      ? isNotNull(dataRoomBoardItem.archivedAt)
      : VISIBLE_TASK_WHERE,
  ];
  if (params.unsectioned) {
    conds.push(isNull(dataRoomBoardItem.sectionId));
  } else if (params.sectionId) {
    conds.push(eq(dataRoomBoardItem.sectionId, params.sectionId));
  }
  const boxFilter = buildTaskFilterWhereFromBox(params.filter);
  if (boxFilter) conds.push(boxFilter);
  const attentionFilter = buildRequestAttentionWhere(params.attention);
  if (attentionFilter) conds.push(attentionFilter);
  const statusFilter = buildStatusWhere(params.statuses);
  if (statusFilter) conds.push(statusFilter);
  const assigneeFilter = buildAssigneeWhere(
    parseTaskFilterCsv(params.assignees),
  );
  if (assigneeFilter) conds.push(assigneeFilter);
  // Multi-select CSV; single value keeps the indexed eq() path.
  const createdByIds = parseTaskFilterCsv(params.createdBy);
  if (createdByIds.length === 1) {
    conds.push(eq(dataRoomBoardItem.createdByUserId, defined(createdByIds[0])));
  } else if (createdByIds.length > 1) {
    conds.push(inArray(dataRoomBoardItem.createdByUserId, createdByIds));
  }
  const startFilter = buildDateRangeWhere(dataRoomBoardItem.startAt, {
    from: params.startFrom,
    to: params.startTo,
  });
  if (startFilter) conds.push(startFilter);
  const dueFilter = buildDateRangeWhere(dataRoomBoardItem.dueAt, {
    from: params.dueFrom,
    to: params.dueTo,
  });
  if (dueFilter) conds.push(dueFilter);
  const actionFilter = buildActionWhere(params.actionTypes);
  if (actionFilter) conds.push(actionFilter);
  const titleFilter = buildTitleWhere(params.title);
  if (titleFilter) conds.push(titleFilter);
  // Seeded with dataRoomId + visibility above: never empty.
  return andAll(...conds);
}
async function listTaskIds(
  where: SQL,
  sort: string | undefined,
  skip: number,
  take: number,
): Promise<string[]> {
  const rows = await db
    .select({ id: dataRoomBoardItem.id })
    .from(dataRoomBoardItem)
    .where(where)
    .orderBy(...buildTaskListOrderBy(sort))
    .offset(skip)
    .limit(take);
  return rows.map((row) => row.id);
}
async function fetchTasksByIds(ids: string[]) {
  if (ids.length === 0) return [];
  const rows = await db.query.dataRoomBoardItem.findMany({
    columns: {
      id: true,
      title: true,
      status: true,
      requestStatus: true,
      startAt: true,
      dueAt: true,
      orderIndex: true,
      sectionId: true,
    },
    where: { id: { in: ids } },
    with: {
      dataRoomBoardItemAssignees: {
        columns: {
          userId: true,
        },
        with: {
          User: {
            columns: {
              id: true,
              name: true,
              email: true,
              image: true,
            },
          },
        },
      },
      dataRoomBoardItemActions: {
        columns: {
          type: true,
          linkName: true,
          linkUrl: true,
          documentId: true,
          uploadNodeId: true,
        },
        with: {
          document: {
            columns: {
              id: true,
              name: true,
            },
          },
          uploadNode: {
            columns: {
              id: true,
              name: true,
              parentId: true,
            },
          },
        },
        limit: 1,
      },
    },
    extras: {
      commentsCount: (t) =>
        relatedCount(
          dataRoomBoardItemComment,
          sql`${fk(dataRoomBoardItemComment.itemId)} = ${t.id}`,
        ),
    },
  });
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids.flatMap((id) => {
    const row = byId.get(id);
    return row ? [row] : [];
  });
}
/** Plain names for specific folders by id (move-audit context). */
export async function getParentFolderNames(
  dataRoomId: string,
  parentIds: readonly (string | null | undefined)[],
): Promise<Map<string, string>> {
  const ids = [...new Set(parentIds.filter((id): id is string => Boolean(id)))];
  const names = new Map<string, string>();
  if (ids.length === 0) return names;
  const parents = await db.query.node.findMany({
    columns: { id: true, name: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.dataRoomId, dataRoomId),
          eq(t.spaceType, "DATAROOM"),
          inArray(t.id, ids),
        ),
    },
  });
  for (const parent of parents) names.set(parent.id, parent.name);
  return names;
}

/** Path labels for specific folders only (upload folders + ancestors), depth/row-capped —
 * fetching every room folder is unbounded for mega-rooms. */
const MAX_FOLDER_LABEL_ROWS = 2000;
const MAX_FOLDER_LABEL_DEPTH = 64;

export const getRoomFolderLabels = cache(
  async (
    dataRoomId: string,
    organizationId: string,
    folderIds: readonly string[] = [],
  ): Promise<Map<string, string>> => {
    const rows: Array<{
      id: string;
      name: string;
      parentId: string | null;
    }> = [];
    const fetched = new Set<string>();
    let frontier = [...new Set(folderIds)].filter(Boolean);
    for (
      let depth = 0;
      frontier.length > 0 &&
      depth < MAX_FOLDER_LABEL_DEPTH &&
      rows.length < MAX_FOLDER_LABEL_ROWS;
      depth++
    ) {
      const batch = await db.query.node.findMany({
        columns: { id: true, name: true, parentId: true },
        where: {
          RAW: (t) =>
            defined(
              andAll(
                eq(t.dataRoomId, dataRoomId),
                roomInOrg(dataRoomId, organizationId),
                eq(t.spaceType, "DATAROOM"),
                eq(t.nodeType, "FOLDER"),
                eq(t.status, "active"),
                inArray(t.id, frontier),
              ),
            ),
        },
        limit: MAX_FOLDER_LABEL_ROWS - rows.length,
      });
      if (batch.length === 0) break;
      const next: string[] = [];
      for (const row of batch) {
        if (fetched.has(row.id)) continue;
        fetched.add(row.id);
        rows.push(row);
        if (row.parentId && !fetched.has(row.parentId)) next.push(row.parentId);
      }
      frontier = [...new Set(next)];
    }
    return folderDisplayLabels(rows);
  },
);
type TaskRow = Awaited<ReturnType<typeof fetchTasksByIds>>[number];
function mapAssignees(assignees: TaskRow["dataRoomBoardItemAssignees"]) {
  return assignees.map((row) => ({
    userId: row.User.id,
    name: row.User.name,
    email: row.User.email,
    image: row.User.image,
  }));
}
function mapTaskListItem(
  item: TaskRow,
  folderLabels?: Map<string, string>,
): Task {
  const action = item.dataRoomBoardItemActions[0] ?? null;
  return {
    id: item.id,
    title: item.title,
    status: item.status,
    requestStatus: item.requestStatus
      ? item.requestStatus
      : action?.type === "FILE_UPLOAD"
        ? "REQUESTED"
        : null,
    startAt: item.startAt?.toISOString() ?? null,
    dueAt: item.dueAt?.toISOString() ?? null,
    orderIndex: item.orderIndex,
    sectionId: item.sectionId,
    assignees: mapAssignees(item.dataRoomBoardItemAssignees),
    commentCount: item.commentsCount,
    action: mapBoardItemAction(action, folderLabels),
  };
}
export interface TasksSummaryOptions {
  dataRoomId: string;
  organizationId: string;
  filter?: TaskBoxFilter | undefined;
  attention?: TaskRequestAttention | undefined;
}
export async function getTasksSummary(
  params: TasksSummaryOptions,
): Promise<TaskSummary> {
  const { dataRoomId, organizationId, filter, attention } = params;
  const globalWhere = andAll(
    eq(dataRoomBoardItem.dataRoomId, dataRoomId),
    roomInOrg(dataRoomId, organizationId),
    VISIBLE_TASK_WHERE,
    isNull(dataRoomBoardItem.parentItemId),
  );
  // Archived box scopes sections/counts to archived tasks only.
  const boxParams = filter ? taskBoxFilterParams(filter) : undefined;
  const scopeWhere = andAll(
    eq(dataRoomBoardItem.dataRoomId, dataRoomId),
    roomInOrg(dataRoomId, organizationId),
    boxParams?.archivedOnly
      ? isNotNull(dataRoomBoardItem.archivedAt)
      : VISIBLE_TASK_WHERE,
    isNull(dataRoomBoardItem.parentItemId),
  );
  const scopeWhereArchived = andAll(
    eq(dataRoomBoardItem.dataRoomId, dataRoomId),
    roomInOrg(dataRoomId, organizationId),
    isNull(dataRoomBoardItem.parentItemId),
  );
  const filteredWhere = andAll(
    scopeWhere,
    buildTaskFilterWhereFromBox(filter) ?? sql`true`,
    buildRequestAttentionWhere(attention) ?? sql`true`,
  );
  const [
    sections,
    statusGroups,
    sectionGroups,
    overdueCount,
    archivedCount,
    awaitingReview,
    overdueRequests,
  ] = await Promise.all([
    db.query.dataRoomBoardSection.findMany({
      where: {
        RAW: (t) =>
          andAll(
            eq(t.dataRoomId, dataRoomId),
            roomInOrg(dataRoomId, organizationId),
          ),
      },
      columns: {
        id: true,
        name: true,
        description: true,
        orderIndex: true,
      },
      orderBy: { orderIndex: "asc" },
    }),
    db
      .select({
        status: dataRoomBoardItem.status,
        count: count(),
      })
      .from(dataRoomBoardItem)
      .where(globalWhere)
      .groupBy(dataRoomBoardItem.status),
    db
      .select({
        sectionId: dataRoomBoardItem.sectionId,
        count: count(),
      })
      .from(dataRoomBoardItem)
      .where(filteredWhere)
      .groupBy(dataRoomBoardItem.sectionId),
    db.$count(dataRoomBoardItem, andAll(globalWhere, buildOverdueWhere())),
    db.$count(
      dataRoomBoardItem,
      andAll(scopeWhereArchived, isNotNull(dataRoomBoardItem.archivedAt)),
    ),
    // Banner counts stay room-global (not scoped by box/attention).
    db.$count(
      dataRoomBoardItem,
      andAll(globalWhere, buildAwaitingReviewWhere()),
    ),
    db.$count(
      dataRoomBoardItem,
      andAll(globalWhere, buildOverdueRequestWhere()),
    ),
  ]);
  const statusCounts: Record<BoardItemStatus, number> = {
    OPEN: 0,
    IN_PROGRESS: 0,
    COMPLETE: 0,
    CANCELLED: 0,
  };
  for (const group of statusGroups) {
    statusCounts[group.status] = group.count;
  }
  const countBySectionId = new Map<string, number>();
  let total = 0;
  let unSectionedTaskCount = 0;
  for (const group of sectionGroups) {
    total += group.count;
    if (group.sectionId === null) {
      unSectionedTaskCount = group.count;
    } else {
      countBySectionId.set(group.sectionId, group.count);
    }
  }
  const allCount = Object.values(statusCounts).reduce(
    (sum, value) => sum + value,
    0,
  );
  const boxCounts: TaskBoxFilterCounts = {
    open: OPEN_TASK_STATUSES.reduce(
      (sum, status) => sum + statusCounts[status],
      0,
    ),
    overdue: overdueCount,
    complete: statusCounts.COMPLETE,
    cancelled: statusCounts.CANCELLED,
    archived: archivedCount,
    all: allCount,
  };
  return {
    boxCounts,
    total,
    sections: sections.map((section) => ({
      ...section,
      taskCount: countBySectionId.get(section.id) ?? 0,
    })),
    unSectionedTaskCount,
    awaitingReview,
    overdueRequests,
  };
}
export interface TasksListOptions {
  dataRoomId: string;
  organizationId: string;
  sectionId?: string | undefined;
  unsectioned?: boolean | undefined;
  page?: number | undefined;
  perPage?: number | undefined;
  sort?: string | undefined;
  title?: string | undefined;
  filter?: TaskBoxFilter | undefined;
  attention?: TaskRequestAttention | undefined;
  statuses?: BoardItemStatus[] | undefined;
  assignees?: string | undefined;
  startFrom?: string | undefined;
  startTo?: string | undefined;
  dueFrom?: string | undefined;
  dueTo?: string | undefined;
  actionTypes?: string | undefined;
  createdBy?: string | undefined;
}
export async function getTasksList(params: TasksListOptions): Promise<Tasks> {
  const {
    dataRoomId,
    organizationId,
    sectionId,
    unsectioned = false,
    page = 1,
    perPage = 10,
    sort,
    title,
    filter,
    attention,
    statuses,
    assignees,
    startFrom,
    startTo,
    dueFrom,
    dueTo,
    actionTypes,
    createdBy,
  } = params;
  const where = buildListWhere({
    dataRoomId,
    organizationId,
    sectionId,
    unsectioned,
    filter,
    attention,
    title,
    statuses,
    assignees,
    startFrom,
    startTo,
    dueFrom,
    dueTo,
    actionTypes,
    createdBy,
  });
  const window = boundedPage(page, perPage);
  const boundedPerPage = window.perPage;
  const [total, ids] = await Promise.all([
    db.$count(dataRoomBoardItem, where),
    listTaskIds(where, sort, window.offset, boundedPerPage),
  ]);
  const items = await fetchTasksByIds(ids);
  const folderLabels =
    items.length > 0
      ? await getRoomFolderLabels(
          dataRoomId,
          organizationId,
          items.flatMap((item) => {
            const uploadNodeId = item.dataRoomBoardItemActions[0]?.uploadNodeId;
            return uploadNodeId ? [uploadNodeId] : [];
          }),
        )
      : new Map<string, string>();
  const pageCount = boundedPageCount(
    total === 0 ? 1 : Math.ceil(total / boundedPerPage),
    boundedPerPage,
  );
  return {
    items: items.map((item) => mapTaskListItem(item, folderLabels)),
    total,
    pageCount,
    servedPage: window.page,
  };
}
