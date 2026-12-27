import "server-only";

import { and, db, eq, type DbOrTx } from "@hvelv/db";
import { dataRoom } from "@hvelv/db/schema";

import { contentScopeForRole } from "@/features/auth";
import { roomVisibleToActor } from "@/lib/api/roomExclusion";
import { isUuid } from "@/lib/utils/isUuid";

const NOT_FOUND = "Dataroom not found or access denied";

export const ARCHIVED_DATAROOM_ERROR =
  "This data room is archived and cannot be modified";

export type DataroomUploadPolicy = {
  roomOnlyUploads: boolean;
};

/** `null` means trusted internal caller; all guards take the actor so exclusion applies. */
export type RoomActor = {
  userId: string;
  scope: "ALL" | "SHARED";
} | null;

/** Guard input: `null` is trusted, `undefined` is an unresolved actor and fails closed. */
export type RoomActorInput = RoomActor | undefined;

/** Job-time actor resolution (ALL behaves as admin). Returns `undefined` when membership or
 * role resolution fails, distinct from `null` (trusted). The legacy overload keeps the old
 * `{ actor } | null` type for existing callers, whose falsy checks still work. */
export function roomActorForUser(
  organizationId: string,
  userId: string,
): Promise<NonNullable<RoomActor> | null>;
export async function roomActorForUser(
  organizationId: string,
  userId: string,
): Promise<RoomActorInput> {
  const membership = await db.query.Member.findFirst({
    columns: { role: true },
    where: { organizationId, userId },
  });
  if (!membership) return undefined;
  return {
    userId,
    scope: contentScopeForRole(membership.role as "owner" | "admin" | "member"),
  };
}

/** The actor of a server action: the signed-in member of the active org. */
export function actionRoomActor(context: {
  user: { id: string };
  role: "owner" | "admin" | "member";
}): NonNullable<RoomActor> {
  return {
    userId: context.user.id,
    scope: contentScopeForRole(context.role),
  };
}

async function loadRoom(
  dataRoomId: string,
  organizationId: string,
  actor: RoomActorInput,
) {
  // An unresolved actor is not a trusted caller: fail closed.
  if (actor === undefined) return null;
  // Ids reach here from action inputs; a malformed one is just "not found".
  if (!isUuid(dataRoomId)) return null;
  const room = await db.query.dataRoom.findFirst({
    columns: { id: true, isArchived: true, roomOnlyUploads: true },
    where: { id: dataRoomId, organizationId },
  });
  if (!room) return null;
  if (actor && !(await roomVisibleToActor(dataRoomId, actor))) return null;
  return room;
}

/** One lookup checks org ownership, non-archived, and `roomOnlyUploads` mirroring. */
export async function findDataroomUploadPolicy(
  dataRoomId: string | null | undefined,
  organizationId: string,
  actor: RoomActorInput,
): Promise<DataroomUploadPolicy | null> {
  if (!dataRoomId) return null;
  const room = await loadRoom(dataRoomId, organizationId, actor);
  if (!room || room.isArchived) return null;
  return { roomOnlyUploads: room.roomOnlyUploads };
}

export async function dataroomOrgAccessError(
  dataRoomId: string | null | undefined,
  organizationId: string,
  actor: RoomActorInput,
): Promise<string | null> {
  if (!dataRoomId) return NOT_FOUND;
  return (await loadRoom(dataRoomId, organizationId, actor)) ? null : NOT_FOUND;
}

/** Boolean visibility in-org (org + exclusion + scope), via the same loadRoom. */
export async function dataroomVisibleToActor(
  dataRoomId: string,
  organizationId: string,
  actor: RoomActorInput,
): Promise<boolean> {
  return (await loadRoom(dataRoomId, organizationId, actor)) !== null;
}

/** In-tx writable gate: row-locks the room (org-scoped) and re-asserts
 * visibility + non-archived, returning the error string or null. */
export async function lockRoomWritableErrorTx(
  tx: DbOrTx,
  dataRoomId: string,
  organizationId: string,
  actor: RoomActorInput,
): Promise<string | null> {
  if (!isUuid(dataRoomId)) return NOT_FOUND;
  // Fail before taking a lock when the actor could not be resolved.
  if (actor === undefined) return NOT_FOUND;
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
  if (!row) return NOT_FOUND;
  if (actor && !(await roomVisibleToActor(dataRoomId, actor))) return NOT_FOUND;
  return row.isArchived ? ARCHIVED_DATAROOM_ERROR : null;
}

export async function dataroomAccessErrors(
  dataRoomId: string,
  organizationId: string,
  actor: RoomActorInput,
): Promise<{ access: string | null; writable: string | null }> {
  const room = await loadRoom(dataRoomId, organizationId, actor);
  if (!room) return { access: NOT_FOUND, writable: NOT_FOUND };
  return {
    access: null,
    writable: room.isArchived ? ARCHIVED_DATAROOM_ERROR : null,
  };
}

export async function dataroomWritableError(
  dataRoomId: string | null | undefined,
  organizationId: string,
  actor: RoomActorInput,
): Promise<string | null> {
  if (!dataRoomId) return NOT_FOUND;
  const room = await loadRoom(dataRoomId, organizationId, actor);
  if (!room) return NOT_FOUND;
  return room.isArchived ? ARCHIVED_DATAROOM_ERROR : null;
}
