import "server-only";

import { and, eq, inArray, type DbOrTx } from "@hvelv/db";
import { dataRoomExcludedMember, Member } from "@hvelv/db/schema";

import { contentScopeForRole } from "@/features/auth";

/** Effective room visibility for a candidate set, resolved once. */
export interface RoomAudienceScope {
  /** null means the filter is not room-bound (org-wide). */
  dataRoomId: string | null;
  excluded: Set<string>;
  /** Admins and owners bypass room exclusion. */
  adminUserIds: Set<string>;
}

/** One audience resolution: admins bypass exclusion; members see non-excluded rooms; null = no room. */
export async function resolveRoomAudienceScope(
  tx: DbOrTx,
  input: {
    organizationId: string;
    dataRoomId: string | null | undefined;
    userIds: string[];
  },
): Promise<RoomAudienceScope | null> {
  const userIds = [...new Set(input.userIds)].filter(Boolean);
  const dataRoomId = input.dataRoomId ?? null;
  if (!dataRoomId) {
    return {
      dataRoomId: null,
      excluded: new Set(),
      adminUserIds: new Set(),
    };
  }

  const [room, members, excludedRows] = await Promise.all([
    tx.query.dataRoom.findFirst({
      columns: { id: true },
      where: { id: dataRoomId, organizationId: input.organizationId },
    }),
    userIds.length === 0
      ? Promise.resolve([] as { userId: string; role: string }[])
      : tx
          .select({ userId: Member.userId, role: Member.role })
          .from(Member)
          .where(
            and(
              eq(Member.organizationId, input.organizationId),
              inArray(Member.userId, userIds),
            ),
          ),
    userIds.length === 0
      ? Promise.resolve([] as { userId: string | null }[])
      : tx
          .select({ userId: dataRoomExcludedMember.userId })
          .from(dataRoomExcludedMember)
          .where(
            and(
              eq(dataRoomExcludedMember.dataRoomId, dataRoomId),
              inArray(dataRoomExcludedMember.userId, userIds),
            ),
          ),
  ]);
  if (!room) return null;

  return {
    dataRoomId,
    excluded: new Set(
      excludedRows.map((row) => row.userId).filter((id): id is string => !!id),
    ),
    adminUserIds: new Set(
      members
        .filter(
          (m) =>
            contentScopeForRole(m.role as "owner" | "admin" | "member") ===
            "ALL",
        )
        .map((m) => m.userId),
    ),
  };
}

/** Applies a resolved scope: null (missing room) hides everyone, org-wide hides no one. */
export function visibleRoomRecipientIds(
  userIds: readonly string[],
  scope: RoomAudienceScope | null,
): string[] {
  if (!scope) return [];
  if (!scope.dataRoomId) return [...userIds];
  return userIds.filter(
    (id) => scope.adminUserIds.has(id) || !scope.excluded.has(id),
  );
}
