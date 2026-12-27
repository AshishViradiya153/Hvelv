import { isAdmin } from "@/features/auth";

import "server-only";

import { and, db, eq, inArray, notExists, sql, type SQL } from "@hvelv/db";
import { dataRoom, dataRoomExcludedMember, node } from "@hvelv/db/schema";

import type { RoomVisibilityActor } from "@/lib/api/roomExclusion";
import type { FolderDbStatus } from "@/lib/constants";

/** Mirror of roomVisibleToActor at query level (ALL bypasses exclusion). */
function roomVisibilityCondition(
  actor: RoomVisibilityActor | undefined,
): SQL | undefined {
  if (!actor || isAdmin(actor.role)) return undefined;
  return notExists(
    db
      .select({ one: sql`1` })
      .from(dataRoomExcludedMember)
      .where(
        and(
          eq(dataRoomExcludedMember.dataRoomId, dataRoom.id),
          eq(dataRoomExcludedMember.userId, actor.userId),
        ),
      ),
  );
}

/** Room membership chips for library document rows (deduped by room id). */
export async function loadDocDatarooms(
  ids: string[],
  listStatus: FolderDbStatus,
  organizationId: string,
  actor?: RoomVisibilityActor | undefined,
): Promise<Map<string, Array<{ id: string; name: string }>>> {
  const dataroomsByDocId = new Map<
    string,
    Array<{ id: string; name: string }>
  >();
  if (ids.length === 0) return dataroomsByDocId;

  const dataroomRows = await db
    .select({
      documentId: node.documentId,
      id: dataRoom.id,
      name: dataRoom.name,
    })
    .from(node)
    .innerJoin(dataRoom, eq(node.dataRoomId, dataRoom.id))
    .where(
      and(
        eq(node.spaceType, "DATAROOM"),
        eq(node.nodeType, "DOCUMENT"),
        inArray(node.documentId, ids),
        eq(node.organizationId, organizationId),
        eq(dataRoom.organizationId, organizationId),
        eq(node.status, listStatus),
        roomVisibilityCondition(actor),
      ),
    );

  const seenByDocId = new Map<string, Set<string>>();
  for (const row of dataroomRows) {
    if (!row.documentId) continue;
    const entry = { id: row.id, name: row.name };
    let seen = seenByDocId.get(row.documentId);
    if (!seen) {
      seen = new Set();
      seenByDocId.set(row.documentId, seen);
    }
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    const list = dataroomsByDocId.get(row.documentId);
    if (list) list.push(entry);
    else dataroomsByDocId.set(row.documentId, [entry]);
  }
  return dataroomsByDocId;
}
