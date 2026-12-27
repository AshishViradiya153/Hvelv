import "server-only";

import { db, eq, ilike } from "@hvelv/db";
import { escapeLikePattern } from "@hvelv/shared/lib/escapeLike";

import { andAll } from "@/lib/db/sqlPredicates";
import { collisionName, resolveUniqueName } from "@/lib/utils/collisionName";

export async function uniqueRoomName(
  organizationId: string,
  baseName: string,
): Promise<string> {
  const trimmed = baseName.trim() || "Dataroom";
  const existing = await db.query.dataRoom.findMany({
    columns: { name: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.organizationId, organizationId),
          ilike(t.name, `${escapeLikePattern(trimmed)}%`),
        ),
    },
  });
  const used = new Set(existing.map((row) => row.name.toLowerCase()));
  return (
    resolveUniqueName(trimmed, (candidate) =>
      used.has(candidate.toLowerCase()),
    ) ?? collisionName(trimmed)
  );
}
