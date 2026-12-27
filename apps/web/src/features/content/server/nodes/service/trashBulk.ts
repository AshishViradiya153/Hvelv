import "server-only";

import { eq, inArray, sql, type DbOrTx } from "@hvelv/db";
import { node } from "@hvelv/db/schema";

import { ApiError } from "@/lib/api/errors";
import { andAll } from "@/lib/db/sqlPredicates";

import { lockNodeParents, type NodeScope } from "../ordering";
import { MAX_TREE_DEPTH } from "./helpers/treeDepth";

/** Bulk LIBRARY-document trash: one parent-lock pass, one row-lock pass and
 *  one recursive update for the whole selection (trashNode cost ~6 round trips
 *  per document). Ranks are room-only, so ordering columns stay untouched. */
export async function trashLibraryDocumentNodesTx(
  tx: DbOrTx,
  input: {
    organizationId: string;
    nodeIds: string[];
    actorId?: string | null | undefined;
  },
): Promise<void> {
  const nodeIds = [...new Set(input.nodeIds)];
  if (nodeIds.length === 0) return;
  const scope: NodeScope = {
    spaceType: "LIBRARY",
    organizationId: input.organizationId,
  };

  // Snapshot parents, take their advisory locks, then row-lock the placements.
  // Same lock order as trashNode: parent advisory first, node rows after.
  const roots = await tx.query.node.findMany({
    columns: { id: true, parentId: true },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.id, nodeIds),
          eq(t.organizationId, input.organizationId),
          eq(t.spaceType, "LIBRARY"),
          eq(t.nodeType, "DOCUMENT"),
        ),
    },
  });
  if (roots.length !== nodeIds.length) {
    throw new ApiError({ code: "not_found", message: "Node not found" });
  }
  const parentById = new Map(roots.map((root) => [root.id, root.parentId]));
  await lockNodeParents(tx, scope, [...parentById.values()]);

  const locked = await tx
    .select({ id: node.id, parentId: node.parentId, status: node.status })
    .from(node)
    .where(inArray(node.id, nodeIds))
    .orderBy(node.id)
    .for("update");
  const lockedById = new Map(locked.map((row) => [row.id, row]));
  for (const id of nodeIds) {
    const row = lockedById.get(id);
    if (!row) {
      throw new ApiError({ code: "not_found", message: "Node not found" });
    }
    // Re-read under lock: a concurrent move means we hold the wrong parent lock.
    if ((row.parentId ?? null) !== (parentById.get(id) ?? null)) {
      throw new ApiError({
        code: "conflict",
        message: "Node changed concurrently; retry the trash",
      });
    }
  }

  const activeIds = locked
    .filter((row) => row.status === "active")
    .map((row) => row.id);
  if (activeIds.length === 0) return;

  const seeds = sql.join(
    activeIds.map((id) => sql`(${id}::uuid)`),
    sql`, `,
  );
  const trashSubtree = () =>
    tx.execute(sql`WITH RECURSIVE subtree AS (
      SELECT id, "parentId", 0 AS depth FROM node WHERE id IN (${seeds})
      UNION ALL
      SELECT n.id, n."parentId", s.depth + 1
      FROM node n JOIN subtree s ON n."parentId" = s.id
      WHERE s.depth < ${MAX_TREE_DEPTH}
    )
    UPDATE node n SET
      "status" = 'trashed',
      "deletedAt" = now(),
      "originalParentId" = n."parentId",
      "updatedAt" = now(),
      "updatedBy" = ${input.actorId ?? null}
    WHERE n.id IN (SELECT id FROM subtree) AND n."status" = 'active'`);
  await trashSubtree();
  // Second sweep catches writes that committed between the row-lock snapshot
  // and the first update; anything later already held our parent lock.
  await trashSubtree();
}
