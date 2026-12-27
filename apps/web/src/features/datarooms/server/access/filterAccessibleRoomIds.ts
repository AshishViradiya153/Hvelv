import "server-only";

import { and, db, eq, exists, inArray, sql } from "@hvelv/db";
import { dataRoomExcludedMember } from "@hvelv/db/schema";

import { andAll } from "@/lib/db/sqlPredicates";

import { roomVisibilityPredicate } from "./roomVisibility";

export async function filterAccessibleRoomIds(params: {
  organizationId: string;
  userId: string;
  scope: "ALL" | "SHARED";
  candidateIds: string[];
  excludeArchived?: boolean | undefined;
}): Promise<string[]> {
  const uniqueIds = [...new Set(params.candidateIds)];
  if (uniqueIds.length === 0) {
    return [];
  }

  const rows = await db.query.dataRoom.findMany({
    columns: { id: true },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.id, uniqueIds),
          eq(t.organizationId, params.organizationId),
          ...(params.excludeArchived ? [eq(t.isArchived, false)] : []),
          roomVisibilityPredicate({
            role: sql`${params.scope === "ALL" ? "admin" : "member"}`,
            excluded: exists(
              db
                .select({ one: sql`1` })
                .from(dataRoomExcludedMember)
                .where(
                  and(
                    eq(dataRoomExcludedMember.dataRoomId, t.id),
                    eq(dataRoomExcludedMember.userId, params.userId),
                  ),
                ),
            ),
          }),
        ),
    },
  });

  const allowed = new Set(rows.map((row) => row.id));
  return uniqueIds.filter((id) => allowed.has(id));
}
