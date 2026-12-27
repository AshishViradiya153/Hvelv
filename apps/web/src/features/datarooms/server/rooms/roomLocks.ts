import "server-only";

import { and, eq, type DbOrTx } from "@hvelv/db";
import { dataRoom } from "@hvelv/db/schema";

import { ApiError } from "@/lib/api/errors";

/** Row-locks the room and re-asserts writability in the caller's tx, serializing against archive.
 * The lock is always org-scoped: `organizationId` is the caller's organization, so the lock
 * also proves tenant ownership of `dataRoomId`. */
export async function lockWritableRoomTx(
  tx: DbOrTx,
  dataRoomId: string,
  organizationId: string,
): Promise<void> {
  const [row] = await tx
    .select({ isArchived: dataRoom.isArchived })
    .from(dataRoom)
    .where(
      and(
        eq(dataRoom.id, dataRoomId),
        eq(dataRoom.organizationId, organizationId),
      ),
    )
    .for("update")
    .limit(1);
  if (!row || row.isArchived) {
    throw new ApiError({
      code: "bad_request",
      message: "This data room is archived and cannot be modified",
    });
  }
}

/** Room names are unique per org, ignoring case and surrounding whitespace. */
export function normalizedRoomName(name: string): string {
  return name.trim().toLowerCase();
}

export function roomNameLockKey(organizationId: string, name: string): string {
  return `room-name:${organizationId}:${normalizedRoomName(name)}`;
}
