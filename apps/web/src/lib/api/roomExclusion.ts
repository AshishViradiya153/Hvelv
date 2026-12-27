import "server-only";

import { db, type MemberRole } from "@hvelv/db";

import { isAdmin } from "@/features/auth/shared/roles";

/** Dataroom a content node belongs to (collect-link destination), or null. */
export async function getNodeDataRoomId(
  nodeId: string,
): Promise<string | null> {
  const node = await db.query.node.findFirst({
    columns: { dataRoomId: true },
    where: { id: nodeId },
  });
  return node?.dataRoomId ?? null;
}

async function isExcludedFromRoom(
  dataroomId: string,
  userId: string,
): Promise<boolean> {
  const excluded = await db.query.dataRoomExcludedMember.findFirst({
    columns: { dataRoomId: true },
    where: { dataRoomId: dataroomId, userId },
  });
  return Boolean(excluded);
}

export type RoomVisibilityActor = {
  userId: string;
  role?: MemberRole | undefined;
  scope?: "ALL" | "SHARED" | undefined;
};

/** Owners and admins bypass room exclusion. */
function seesAllRooms(actor: RoomVisibilityActor): boolean {
  return isAdmin(actor.role) || actor.scope === "ALL";
}

export function toRoomVisibilityActor(actor: {
  userId: string;
  role?: MemberRole | undefined;
  scope?: "ALL" | "SHARED" | undefined;
}): RoomVisibilityActor {
  return {
    userId: actor.userId,
    role: actor.role,
    scope:
      actor.scope ??
      (actor.role ? (isAdmin(actor.role) ? "ALL" : "SHARED") : undefined),
  };
}

export async function roomVisibleToActor(
  dataroomId: string | null | undefined,
  actor: RoomVisibilityActor,
): Promise<boolean> {
  if (!dataroomId) return false;
  if (seesAllRooms(actor)) return true;
  return !(await isExcludedFromRoom(dataroomId, actor.userId));
}

/** Rooms this actor is explicitly excluded from. Admins are never excluded. */
export async function excludedRoomIds(
  actor: RoomVisibilityActor,
): Promise<string[]> {
  if (seesAllRooms(actor)) return [];
  const rows = await db.query.dataRoomExcludedMember.findMany({
    columns: { dataRoomId: true },
    where: { userId: actor.userId },
  });
  return rows.map((row) => row.dataRoomId);
}

/** Allowlist narrowing for scoped API keys. */
export async function roomAllowlistForActor(
  actor: RoomVisibilityActor & {
    dataroomIds?: readonly string[] | null | undefined;
  },
  _organizationId: string,
): Promise<readonly string[] | undefined> {
  return actor.dataroomIds ?? undefined;
}

/** Order-preserving batch filter, one query; admins see all. */
export async function filterVisibleRooms(
  actor: RoomVisibilityActor,
  roomIds: string[],
): Promise<string[]> {
  if (roomIds.length === 0) return [];
  if (seesAllRooms(actor)) return [...roomIds];
  const excluded = await db.query.dataRoomExcludedMember.findMany({
    columns: { dataRoomId: true },
    where: { userId: actor.userId, dataRoomId: { in: roomIds } },
  });
  const blocked = new Set(excluded.map((e) => e.dataRoomId));
  return roomIds.filter((id) => !blocked.has(id));
}
