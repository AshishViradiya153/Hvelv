import "server-only";

import { db, eq } from "@hvelv/db";

import {
  dataroomAccessErrors,
  type RoomActor,
} from "@/features/datarooms/server/rooms/orgAccess";
import { andAll } from "@/lib/db/sqlPredicates";

export const SAME_ROOM_ERROR =
  "Choose a different dataroom than the one you are viewing";

const TARGET_FOLDER_ERROR =
  "Target folder not found in the destination dataroom";

export async function assertPairAccess(
  organizationId: string,
  sourceDataRoomId: string,
  targetDataRoomId: string,
  actor: RoomActor,
): Promise<string | null> {
  // Both rooms: the transfer writes into the target too.
  const [src, tgt] = await Promise.all([
    dataroomAccessErrors(sourceDataRoomId, organizationId, actor),
    dataroomAccessErrors(targetDataRoomId, organizationId, actor),
  ]);
  return src.access ?? tgt.access ?? src.writable ?? tgt.writable ?? null;
}

export async function assertTargetFolder(
  targetDataRoomId: string,
  targetFolderId: string | null | undefined,
): Promise<string | null> {
  if (!targetFolderId) {
    return null;
  }
  const row = await db.query.node.findFirst({
    columns: { id: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, targetFolderId),
          eq(t.dataRoomId, targetDataRoomId),
          eq(t.spaceType, "DATAROOM"),
          eq(t.nodeType, "FOLDER"),
          eq(t.status, "active"),
        ),
    },
  });
  return row ? null : TARGET_FOLDER_ERROR;
}
