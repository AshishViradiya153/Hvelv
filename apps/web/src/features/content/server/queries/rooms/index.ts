import { jsonTagAnyOfSql } from "@/features/content/server/queries/tags/jsonTagWhere";
import { defined } from "@/lib/defined";

import "server-only";

import { cache } from "react";

import {
  asc,
  db,
  desc,
  eq,
  exists,
  inArray,
  not,
  sql,
  type SQL,
} from "@hvelv/db";
import { dataRoom, dataRoomExcludedMember, node } from "@hvelv/db/schema";
import { boundedPage } from "@hvelv/shared/api/pagination";
import { clampListPerPage } from "@hvelv/shared/lib/listParams";

import { keysetCondition, type CursorPosition } from "@/lib/api/cursorPage";
import { andAll } from "@/lib/db/sqlPredicates";
import { singleflight } from "@/lib/utils/async/singleflight";
import { parseTagIdsFromJson } from "@/lib/utils/misc/jsonMetadata";

export interface Room {
  id: string;
  name: string;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
  documentCount: number;
  folderCount: number;
  tagIds: string[];
  isArchived: boolean;
  enableQA: boolean;
  roomOnlyUploads: boolean;
  ownerId: string;
  purposeType: string | null;
  customPurpose: string | null;
}
export interface RoomsOptions {
  organizationId: string;
  userId?: string | undefined;
  /** Membership exclusion applies to SHARED scope only (mirrors roomVisibleToActor). */
  scope?: "ALL" | "SHARED" | undefined;
  isArchived?: boolean | undefined;
  page?: number | undefined;
  perPage?: number | undefined;
  ids?: string[] | undefined;
  /** Keyset window (v1): read `take` rows after `after`, without a count. */
  take?: number | undefined;
  after?: CursorPosition | undefined;
  /** Backward window: rows strictly newer than this position. */
  before?: CursorPosition | undefined;
  tagIds?: string[] | undefined;
  order?: "asc" | "desc" | undefined;
}
export interface Rooms {
  rooms: Room[];
  total: number;
}
function roomsWhere(params: RoomsOptions): SQL {
  const {
    organizationId,
    userId,
    isArchived = false,
    ids,
    after,
    before,
    order,
    tagIds,
  } = params;
  const tagCond = tagIds?.length
    ? jsonTagAnyOfSql(dataRoom.tags, tagIds)
    : null;
  const direction = order ?? "desc";
  return andAll(
    eq(dataRoom.organizationId, organizationId),
    eq(dataRoom.isArchived, isArchived),
    ...((after ?? before)
      ? [
          keysetCondition(
            dataRoom.createdAt,
            dataRoom.id,
            (after ?? before) as CursorPosition,
            direction,
          ),
        ]
      : []),
    ...(ids?.length ? [inArray(dataRoom.id, ids)] : []),
    ...(tagCond ? [tagCond] : []),
    ...(userId && params.scope !== "ALL"
      ? [
          not(
            exists(
              db
                .select({ one: sql`1` })
                .from(dataRoomExcludedMember)
                .where(
                  andAll(
                    eq(dataRoomExcludedMember.dataRoomId, dataRoom.id),
                    eq(dataRoomExcludedMember.userId, userId),
                  ),
                ),
            ),
          ),
        ]
      : []),
  );
}
async function attachRoomCounts(
  rooms: Array<
    Omit<Room, "documentCount" | "folderCount" | "tagIds"> & {
      tags: unknown;
    }
  >,
): Promise<Room[]> {
  const ids = rooms.map((room) => room.id);
  if (ids.length === 0) {
    return [];
  }
  const countRows = await db
    .select({
      dataRoomId: node.dataRoomId,
      documentCount:
        sql<number>`count(*) filter (where ${node.nodeType} = 'DOCUMENT')`.mapWith(
          Number,
        ),
      folderCount:
        sql<number>`count(*) filter (where ${node.nodeType} = 'FOLDER')`.mapWith(
          Number,
        ),
    })
    .from(node)
    .where(
      andAll(
        inArray(node.dataRoomId, ids),
        eq(node.spaceType, "DATAROOM"),
        eq(node.status, "active"),
        inArray(node.nodeType, ["DOCUMENT", "FOLDER"]),
      ),
    )
    .groupBy(node.dataRoomId);
  const countsById = new Map(
    countRows.map((row) => [
      defined(row.dataRoomId),
      {
        documentCount: row.documentCount,
        folderCount: row.folderCount,
      },
    ]),
  );
  return rooms.map((room) => ({
    id: room.id,
    name: room.name,
    description: room.description,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
    documentCount: countsById.get(room.id)?.documentCount ?? 0,
    folderCount: countsById.get(room.id)?.folderCount ?? 0,
    tagIds: parseTagIdsFromJson(room.tags),
    isArchived: room.isArchived,
    enableQA: room.enableQA,
    roomOnlyUploads: room.roomOnlyUploads,
    ownerId: room.ownerId,
    purposeType: room.purposeType,
    customPurpose: room.customPurpose,
  }));
}
const _getRooms = async (params: RoomsOptions): Promise<Rooms> => {
  // The key must cover every load input: two different `after`/`before`/`order`
  // queries sharing it would hand one caller's rows to the other.
  const key = `rooms:list:${params.organizationId}:${params.isArchived ?? false}:${params.userId ?? ""}:${params.scope ?? ""}:${(params.ids ?? []).join(",")}:${(params.tagIds ?? []).join(",")}:${params.page ?? ""}:${params.perPage ?? ""}:${params.take ?? ""}:${params.order ?? "desc"}:${params.after ? `${String(params.after.at instanceof Date ? params.after.at.getTime() : params.after.at)}/${params.after.id}` : ""}:${params.before ? `${String(params.before.at instanceof Date ? params.before.at.getTime() : params.before.at)}/${params.before.id}` : ""}`;
  return singleflight(key, async () => {
    const where = roomsWhere(params);
    const paginated = params.page !== undefined && params.perPage !== undefined;
    const perPage = paginated
      ? clampListPerPage(params.perPage, {
          defaultPerPage: 10,
          maxPerPage: 100,
        })
      : undefined;
    const window =
      paginated && perPage !== undefined
        ? boundedPage(params.page ?? 1, perPage)
        : undefined;
    let listQuery = db
      .select({
        id: dataRoom.id,
        name: dataRoom.name,
        description: dataRoom.description,
        createdAt: dataRoom.createdAt,
        updatedAt: dataRoom.updatedAt,
        isArchived: dataRoom.isArchived,
        enableQA: dataRoom.enableQA,
        roomOnlyUploads: dataRoom.roomOnlyUploads,
        ownerId: dataRoom.ownerId,
        tags: dataRoom.tags,
        purposeType: dataRoom.purposeType,
        customPurpose: dataRoom.customPurpose,
      })
      .from(dataRoom)
      .where(where)
      .orderBy(
        ...((params.order ?? "desc") === "asc"
          ? [asc(dataRoom.createdAt), asc(dataRoom.id)]
          : [desc(dataRoom.createdAt), desc(dataRoom.id)]),
      )
      .$dynamic();
    if (params.take !== undefined) {
      const rows = await listQuery.limit(
        clampListPerPage(params.take, { defaultPerPage: 25, maxPerPage: 101 }),
      );
      return { rooms: await attachRoomCounts(rows), total: rows.length };
    }
    if (window && perPage !== undefined) {
      listQuery = listQuery.limit(perPage).offset(window.offset);
    }
    const [rows, total] = paginated
      ? await Promise.all([listQuery, db.$count(dataRoom, where)])
      : await listQuery.then((result) => [result, result.length] as const);
    return {
      rooms: await attachRoomCounts(rows),
      total,
    };
  });
};
export const getRooms = cache(_getRooms);

export type RoomOption = { id: string; name: string };

/** Name-sorted id/name options without the list query's count/tag work. */
const _listRoomOptions = async (
  params: Pick<RoomsOptions, "organizationId" | "userId" | "ids">,
): Promise<RoomOption[]> => {
  const key = `rooms:options:${params.organizationId}:${params.userId ?? ""}:${(params.ids ?? []).join(",")}`;
  return singleflight(key, () =>
    db
      .select({ id: dataRoom.id, name: dataRoom.name })
      .from(dataRoom)
      .where(roomsWhere({ ...params, isArchived: false }))
      .orderBy(asc(dataRoom.name), asc(dataRoom.id)),
  );
};
export const listRoomOptions = cache(_listRoomOptions);
