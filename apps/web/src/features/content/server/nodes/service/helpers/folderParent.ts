import "server-only";

import { eq, inArray, type DbOrTx } from "@hvelv/db";
import { node } from "@hvelv/db/schema";

import type { NodeScope } from "@/features/content/server/nodes/ordering";
import { ApiError } from "@/lib/api/errors";
import type { FolderDbStatus } from "@/lib/constants";
import { andAll } from "@/lib/db/sqlPredicates";

/** A node belongs to the scope: same space, org, room or personal owner. */
export function rowInScope(
  scope: NodeScope,
  row: {
    spaceType: string;
    dataRoomId: string | null;
    organizationId: string;
    ownerId?: string | null | undefined;
  },
): boolean {
  if (row.spaceType !== scope.spaceType) return false;
  if (row.organizationId !== scope.organizationId) return false;
  if (scope.spaceType === "DATAROOM") {
    return row.dataRoomId === scope.dataRoomId;
  }
  if (scope.spaceType === "PERSONAL") {
    return row.ownerId === scope.ownerId;
  }
  return true;
}

/** The single parent-folder check every node writer uses (blocks cross-space writes). */
export async function assertFolderParent(
  tx: DbOrTx,
  scope: NodeScope,
  parentId: string,
  status: FolderDbStatus = "active",
): Promise<void> {
  const parent = await tx.query.node.findFirst({
    columns: {
      id: true,
      nodeType: true,
      spaceType: true,
      status: true,
      dataRoomId: true,
      organizationId: true,
      ownerId: true,
    },
    where: {
      RAW: (t) => andAll(eq(t.id, parentId), eq(t.status, status)),
    },
  });
  // One 404 for missing, non-folder, and out-of-scope: no existence oracle.
  if (!parent || parent.nodeType !== "FOLDER" || !rowInScope(scope, parent)) {
    throw new ApiError({
      code: "not_found",
      message:
        status === "active"
          ? "Parent folder not found or not active"
          : "Parent folder not found or not trashed",
    });
  }
}

/** Batch parent guard: one id-ordered FOR UPDATE locks every parent, then
 *  each is asserted like assertFolderParent. Creators re-check under the row
 *  lock, so a concurrent trash serializes against the insert. */
export async function lockAndAssertFolderParents(
  tx: DbOrTx,
  scope: NodeScope,
  parentIds: readonly string[],
  status: FolderDbStatus = "active",
): Promise<void> {
  const ids = [...new Set(parentIds)].sort();
  if (ids.length === 0) return;
  const rows = await tx
    .select({
      id: node.id,
      nodeType: node.nodeType,
      spaceType: node.spaceType,
      status: node.status,
      dataRoomId: node.dataRoomId,
      organizationId: node.organizationId,
      ownerId: node.ownerId,
    })
    .from(node)
    .where(inArray(node.id, ids))
    .orderBy(node.id)
    .for("update");
  const byId = new Map(rows.map((row) => [row.id, row]));
  for (const parentId of ids) {
    const parent = byId.get(parentId);
    if (
      !parent ||
      parent.nodeType !== "FOLDER" ||
      parent.status !== status ||
      !rowInScope(scope, parent)
    ) {
      throw new ApiError({
        code: "not_found",
        message:
          status === "active"
            ? "Parent folder not found or not active"
            : "Parent folder not found or not trashed",
      });
    }
  }
}
