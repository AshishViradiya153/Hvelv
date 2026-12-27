import "server-only";

import { eq, inArray, notInArray, type DbOrTx } from "@hvelv/db";

import type { NodeScope } from "@/features/content/server/nodes/ordering";
import { andAll } from "@/lib/db/sqlPredicates";

/** Document ids in the moved subtree that already hold an active target-space
 *  placement; flipping them would violate its partial unique index. */
export async function findTargetSpaceDocumentDuplicates(
  tx: DbOrTx,
  params: {
    documentIds: string[];
    targetScope: NodeScope;
    /** Rows being moved: their own placements are not duplicates. */
    excludeNodeIds: string[];
  },
): Promise<string[]> {
  if (params.documentIds.length === 0) return [];
  const rows = await tx.query.node.findMany({
    columns: { documentId: true, spaceType: true, ownerId: true },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.documentId, params.documentIds),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.status, "active"),
          ...(params.excludeNodeIds.length > 0
            ? [notInArray(t.id, params.excludeNodeIds)]
            : []),
        ),
    },
  });
  const target = params.targetScope;
  const duplicates = rows
    .filter((row) => {
      if (!row.documentId || row.spaceType !== target.spaceType) return false;
      // Space-only columns: PERSONAL uniqueness is per owner.
      return target.spaceType !== "PERSONAL" || row.ownerId === target.ownerId;
    })
    .map((row) => row.documentId)
    .filter((id): id is string => Boolean(id));
  return [...new Set(duplicates)];
}
