import { ApiError } from "@/lib/api/errors";

import "server-only";

import { and, eq, inArray, isNull, ne, sql, type DbOrTx } from "@hvelv/db";
import { node } from "@hvelv/db/schema";

import {
  isRankedNodeType,
  keyBefore,
  lockNodeParent,
  lockNodeParents,
  maybeCompact,
  nodeScopeKey,
  respliceRank,
  type NodeScope,
} from "@/features/content/server/nodes/ordering";
import { scopeOfRow } from "@/features/content/server/nodes/service/helpers/batchLookups";
import {
  assertFolderParent,
  rowInScope,
} from "@/features/content/server/nodes/service/helpers/folderParent";
import { nameKeyOf } from "@/features/content/server/nodes/service/helpers/naming/nameKey";
import { scopedDescendantIds } from "@/features/content/server/nodes/service/helpers/queries";
import { findTargetSpaceDocumentDuplicates } from "@/features/content/server/nodes/service/helpers/targetSpaceDuplicates";
import { MAX_TREE_DEPTH } from "@/features/content/server/nodes/service/helpers/treeDepth";
import { andAll } from "@/lib/db/sqlPredicates";
import { resolveUniqueName } from "@/lib/utils/collisionName";

import { NodeNameConflictError } from "./helpers/naming/nodeNameConflictError";
import {
  assertDepthWithinLimit,
  assertNoCycle,
  requireActiveFolderParent,
  scopeWhere,
  type MoveNodeInput,
} from "./shared";

export async function moveNode(
  tx: DbOrTx,
  input: MoveNodeInput,
): Promise<void> {
  const { nodeId, parentId, beforeNodeId } = input;
  const target = await tx.query.node.findFirst({
    columns: {
      id: true,
      dataRoomId: true,
      organizationId: true,
      spaceType: true,
      parentId: true,
      name: true,
      nameKey: true,
      status: true,
      nodeType: true,
      position: true,
      indexNumber: true,
      ownerId: true,
    },
    where: { RAW: (t) => eq(t.id, nodeId) },
  });
  if (!target)
    throw new ApiError({ code: "not_found", message: "Node not found" });
  if (target.status !== "active") {
    throw new ApiError({
      code: "bad_request",
      message: "Cannot move a trashed node; restore it first",
    });
  }
  const scope: NodeScope = scopeOfRow(target);
  if (parentId) {
    await assertFolderParent(tx, scope, parentId);
  }
  const sourceParent = target.parentId ?? null;
  const destParent = parentId ?? null;
  const parents = [...new Set([sourceParent, destParent])];
  await lockNodeParents(tx, scope, parents);
  // Serialize swap-moves (A under B while B under A): lock the source and
  // destination parent rows in id order so the loser re-checks the cycle
  // against the winner's committed state instead of racing past it.
  const pairLockIds = [
    ...new Set([nodeId, destParent].filter((id): id is string => Boolean(id))),
  ].toSorted();
  for (const lockId of pairLockIds) {
    await tx
      .select({ id: node.id })
      .from(node)
      .where(eq(node.id, lockId))
      .for("update")
      .limit(1);
  }
  await lockSubtreeFolders(tx, nodeId);
  // Re-read under the row lock: the pre-lock snapshot may be stale, and parent/scope changes mean
  // the locks cover the wrong scope — fail for a clean retry instead of corrupting the tree.
  const fresh = await tx.query.node.findFirst({
    columns: {
      id: true,
      dataRoomId: true,
      organizationId: true,
      spaceType: true,
      parentId: true,
      name: true,
      nameKey: true,
      status: true,
      nodeType: true,
      indexNumber: true,
      ownerId: true,
    },
    where: { RAW: (t) => eq(t.id, nodeId) },
  });
  if (!fresh)
    throw new ApiError({ code: "not_found", message: "Node not found" });
  if (
    fresh.status !== "active" ||
    fresh.parentId !== target.parentId ||
    fresh.spaceType !== target.spaceType ||
    fresh.organizationId !== target.organizationId ||
    (fresh.dataRoomId ?? null) !== (target.dataRoomId ?? null) ||
    fresh.ownerId !== target.ownerId
  ) {
    throw new ApiError({
      code: "conflict",
      message: "Node changed concurrently; retry the move",
    });
  }
  await assertNoCycle(tx, nodeId, parentId ?? null);
  await assertDepthWithinLimit(tx, destParent, nodeId);
  // Re-verify under a row lock (validation above was advisory only).
  if (destParent) {
    await requireActiveFolderParent(tx, scope, destParent);
  }
  const position = await keyBefore(tx, scope, destParent, beforeNodeId ?? null);
  // Resolve dest name before parentId update (unique name_key). Probe the
  // one conflicting key first; only a real conflict pays the sibling scan.
  let finalName = fresh.name;
  const nameKey = fresh.nameKey;
  const destParentCond = (t: typeof node) =>
    destParent === null ? isNull(t.parentId) : eq(t.parentId, destParent);
  const conflict = await tx.query.node.findFirst({
    columns: { id: true },
    where: {
      RAW: (t) =>
        andAll(
          scopeWhere(scope)(t),
          eq(t.spaceType, scope.spaceType),
          eq(t.status, "active"),
          destParentCond(t),
          eq(t.nameKey, nameKey),
          ne(t.id, nodeId),
        ),
    },
  });
  if (conflict) {
    if (input.nameMode === "reject") {
      throw new NodeNameConflictError(fresh.name);
    }
    const siblings = await tx.query.node.findMany({
      columns: { id: true, nameKey: true },
      where: {
        RAW: (t) =>
          andAll(
            scopeWhere(scope)(t),
            eq(t.spaceType, scope.spaceType),
            eq(t.status, "active"),
            destParentCond(t),
          ),
      },
    });
    const takenKeys = new Set(
      siblings.filter((s) => s.id !== nodeId).map((s) => s.nameKey),
    );
    const resolved = resolveUniqueName(fresh.name, (candidate) =>
      takenKeys.has(nameKeyOf(candidate)),
    );
    if (!resolved) throw new NodeNameConflictError(fresh.name);
    finalName = resolved;
  }
  await tx
    .update(node)
    .set({
      parentId: destParent,
      position,
      name: finalName,
      nameKey: nameKeyOf(finalName),
      updatedAt: new Date(),
    })
    .where(eq(node.id, nodeId));
  const compacted = await maybeCompact(tx, scope, destParent, [position]);
  if (input.deferRanks) return;
  await respliceRank(tx, scope, destParent, {
    id: nodeId,
    position,
    oldRank: fresh.indexNumber,
    sourceParent,
    compacted,
    ranked: isRankedNodeType(fresh.nodeType),
  });
}
/** Row-locks a node and its descendant folders (id order); creators re-check
 *  their parent under FOR UPDATE, so a check on the subtree holds until commit. */
export async function lockSubtreeFolders(
  tx: DbOrTx,
  nodeId: string,
): Promise<void> {
  const { rows: folderRows } = await tx.execute<{
    id: string;
  }>(sql`WITH RECURSIVE down AS (
      SELECT id, "parentId", "nodeType", 0 AS depth FROM node WHERE id = ${nodeId}
      UNION ALL
      SELECT n.id, n."parentId", n."nodeType", d.depth + 1 FROM node n JOIN down d ON n."parentId" = d.id
      WHERE d.depth < ${MAX_TREE_DEPTH}
    ) SELECT id FROM down WHERE "nodeType" = 'FOLDER' ORDER BY id ASC`);
  // Root included in the same id-ordered batch: locking it separately
  // first inverts order against subtree locks held by concurrent ops.
  const folderIds = [
    ...new Set([nodeId, ...folderRows.map((folderRow) => folderRow.id)]),
  ].sort();
  if (folderIds.length > 0) {
    await tx
      .select({ id: node.id })
      .from(node)
      .where(inArray(node.id, folderIds))
      .orderBy(node.id)
      .for("update");
  }
}

/** Row-lock nodes (id order) and return locked statuses for purge paths:
 * a concurrent restore holds the lock until commit, so no stale snapshot. */
export async function lockNodesForUpdate(
  tx: DbOrTx,
  nodeIds: string[],
): Promise<Map<string, string>> {
  const statuses = new Map<string, string>();
  if (nodeIds.length === 0) return statuses;
  const rows = await tx
    .select({ id: node.id, status: node.status })
    .from(node)
    .where(inArray(node.id, [...nodeIds].toSorted()))
    .orderBy(node.id)
    .for("update");
  for (const row of rows) statuses.set(row.id, row.status);
  return statuses;
}

/** Asserts every locked node is still trashed; throws conflict otherwise. */
export function assertAllTrashed(
  statuses: Map<string, string>,
  nodeIds: string[],
): void {
  for (const id of nodeIds) {
    if (statuses.get(id) !== "trashed") {
      throw new ApiError({
        code: "conflict",
        message:
          "This item changed since it was queued for permanent deletion. Refresh and try again.",
      });
    }
  }
}

export async function moveNodeAcrossSpaces(
  tx: DbOrTx,
  input: {
    nodeId: string;
    targetScope: NodeScope;
    parentId: string | null;
    /** Stamped as owner on LIBRARY targets (personal->library moves). */
    libraryOwnerId?: string | null | undefined;
  },
): Promise<void> {
  const { nodeId, targetScope } = input;
  // Canonical order (advisory -> rows, as moveNode): snapshot unlocked,
  // take sorted advisories, then row-lock and re-read. Row-first here
  // deadlocked against rename/move advisory holders.
  const snapshot = await tx.query.node.findFirst({
    columns: {
      id: true,
      organizationId: true,
      spaceType: true,
      dataRoomId: true,
      ownerId: true,
      parentId: true,
      name: true,
      nameKey: true,
      status: true,
      nodeType: true,
      documentId: true,
      position: true,
      indexNumber: true,
    },
    where: { RAW: (t) => eq(t.id, nodeId) },
  });
  if (!snapshot)
    throw new ApiError({ code: "not_found", message: "Node not found" });
  if (snapshot.organizationId !== targetScope.organizationId) {
    throw new ApiError({ code: "not_found", message: "Node not found" });
  }
  if (snapshot.status !== "active") {
    throw new ApiError({
      code: "bad_request",
      message: "Cannot move a trashed node; restore it first",
    });
  }
  if (snapshot.nodeType === "SECTION") {
    throw new ApiError({
      code: "bad_request",
      message: "Sections cannot move between Personal and Library",
    });
  }
  const sourceScope = scopeOfRow(snapshot);
  if (rowInScope(targetScope, snapshot)) {
    return moveNode(tx, { nodeId, parentId: input.parentId ?? null });
  }
  if (
    targetScope.spaceType !== "LIBRARY" &&
    targetScope.spaceType !== "PERSONAL"
  ) {
    throw new ApiError({
      code: "bad_request",
      message: "Cross-space moves are between Personal and Library",
    });
  }

  const destParent = input.parentId ?? null;
  // Globally sorted cross-scope locking: opposite-direction concurrent
  // moves must acquire the same advisory locks in the same order.
  const crossScopeLocks = [
    { scope: targetScope, parentId: destParent },
    { scope: sourceScope, parentId: snapshot.parentId ?? null },
  ]
    .map((entry) => ({
      ...entry,
      lockKey: `node:${nodeScopeKey(entry.scope)}:parent:${entry.parentId ?? ""}`,
    }))
    .filter(
      (entry, idx, arr) =>
        arr.findIndex((e) => e.lockKey === entry.lockKey) === idx,
    )
    .toSorted((a, b) =>
      a.lockKey < b.lockKey ? -1 : a.lockKey > b.lockKey ? 1 : 0,
    );
  for (const entry of crossScopeLocks) {
    await lockNodeParent(tx, entry.scope, entry.parentId);
  }
  if (destParent) {
    await assertFolderParent(tx, targetScope, destParent);
    await requireActiveFolderParent(tx, targetScope, destParent);
  }
  await tx
    .select({ id: node.id })
    .from(node)
    .where(eq(node.id, nodeId))
    .for("update")
    .limit(1);
  // Lock the whole subtree (id-ordered) before snapshotting descendants:
  // a concurrent create under a descendant must not slip a new folder
  // past the flip below and orphan it across spaces.
  await lockSubtreeFolders(tx, nodeId);
  // Re-read under locks: a concurrent move/trash since the snapshot means
  // the advisories cover the wrong parents — fail for a clean retry.
  const targetRow = await tx.query.node.findFirst({
    columns: {
      id: true,
      organizationId: true,
      spaceType: true,
      dataRoomId: true,
      ownerId: true,
      parentId: true,
      name: true,
      nameKey: true,
      documentId: true,
      status: true,
    },
    where: { RAW: (t) => eq(t.id, nodeId) },
  });
  if (
    !targetRow ||
    targetRow.status !== "active" ||
    targetRow.parentId !== snapshot.parentId ||
    targetRow.spaceType !== snapshot.spaceType ||
    targetRow.organizationId !== snapshot.organizationId ||
    (targetRow.dataRoomId ?? null) !== (snapshot.dataRoomId ?? null) ||
    targetRow.ownerId !== snapshot.ownerId
  ) {
    throw new ApiError({
      code: "conflict",
      message: "Node changed concurrently; retry the move",
    });
  }
  await assertDepthWithinLimit(tx, destParent, nodeId);

  const sourceScopeRef =
    sourceScope.spaceType === "DATAROOM"
      ? {
          space: "DATAROOM" as const,
          dataRoomId: sourceScope.dataRoomId,
        }
      : sourceScope.spaceType === "PERSONAL"
        ? {
            space: "PERSONAL" as const,
            organizationId: sourceScope.organizationId,
            ownerId: sourceScope.ownerId,
          }
        : {
            space: "LIBRARY" as const,
            organizationId: sourceScope.organizationId,
          };
  const descendantIds = (
    await scopedDescendantIds(tx, sourceScopeRef, [nodeId])
  ).filter((id) => id !== nodeId);
  // Trashed descendants keep their source-space trash identity: flipping
  // them would leak personal trash into the library (or vice versa).
  if (descendantIds.length > 0) {
    const trashedDescendant = await tx.query.node.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(inArray(t.id, descendantIds), eq(t.status, "trashed")),
      },
    });
    if (trashedDescendant) {
      throw new ApiError({
        code: "bad_request",
        message:
          "Remove trashed items from this folder before moving it between Personal and Library",
      });
    }
  }
  // Documents in the moved subtree (root included), from active placements.
  const subtreeDocIds =
    descendantIds.length > 0
      ? (
          await tx.query.node.findMany({
            columns: { documentId: true, status: true },
            where: { RAW: (t) => inArray(t.id, descendantIds) },
          })
        )
          .filter((r) => r.status === "active")
          .map((r) => r.documentId)
      : [];
  if (targetRow.documentId) subtreeDocIds.push(targetRow.documentId);
  const uniqueDocIds = [...new Set(subtreeDocIds)].filter((id): id is string =>
    Boolean(id),
  );
  if (uniqueDocIds.length > 0) {
    // Lock document rows so concurrent placement inserts (FK KEY SHARE)
    // serialize after these guards instead of slipping in.
    const { document } = await import("@hvelv/db/schema");
    await tx
      .select({ id: document.id })
      .from(document)
      .where(inArray(document.id, uniqueDocIds))
      .orderBy(document.id)
      .for("update");
    // Library->Personal would strip the library placement of dataroom-linked
    // docs in the moved subtree (they stay in rooms but vanish from All
    // Documents, and the new personal placement blocks re-showing). Refuse.
    if (targetScope.spaceType === "PERSONAL") {
      const linked = await tx.query.node.findFirst({
        columns: { id: true },
        where: {
          RAW: (t) =>
            andAll(
              inArray(t.documentId, uniqueDocIds),
              eq(t.organizationId, targetScope.organizationId),
              eq(t.spaceType, "DATAROOM"),
              eq(t.nodeType, "DOCUMENT"),
              eq(t.status, "active"),
            ),
        },
      });
      if (linked) {
        throw new ApiError({
          code: "bad_request",
          message:
            "Documents in this selection belong to a dataroom and cannot move to Personal",
        });
      }
    }
    // A document may hold both a LIBRARY and a PERSONAL placement: flipping
    // this subtree onto one that already has an active target-space placement
    // would violate that space's partial unique index (23505). Fail clearly.
    const duplicates = await findTargetSpaceDocumentDuplicates(tx, {
      documentIds: uniqueDocIds,
      targetScope,
      excludeNodeIds: [nodeId, ...descendantIds],
    });
    if (duplicates.length > 0) {
      throw new ApiError({
        code: "conflict",
        message:
          targetScope.spaceType === "PERSONAL"
            ? "Some documents in this selection already exist in Personal Documents. Remove the duplicate before moving."
            : "Some documents in this selection already exist in All Documents. Remove the duplicate before moving.",
      });
    }
  }
  if (descendantIds.length > 0) {
    const descendants = await tx.query.node.findMany({
      columns: { id: true, nodeType: true, documentId: true, status: true },
      where: { RAW: (t) => inArray(t.id, descendantIds) },
    });
    const activeDescendants = descendants.filter((r) => r.status === "active");
    if (activeDescendants.some((r) => r.nodeType === "SECTION")) {
      throw new ApiError({
        code: "bad_request",
        message: "Sections cannot move between Personal and Library",
      });
    }
    const agreementDocIds = activeDescendants
      .map((r) => r.documentId)
      .filter((id): id is string => Boolean(id));
    if (targetRow.documentId) agreementDocIds.push(targetRow.documentId);
    if (agreementDocIds.length > 0) {
      const { document } = await import("@hvelv/db/schema");
      const agreements = await tx
        .select({ id: document.id })
        .from(document)
        .where(
          and(
            inArray(document.id, [...new Set(agreementDocIds)]),
            eq(document.organizationId, targetScope.organizationId),
            eq(document.isAgreement, true),
          ),
        )
        .limit(1);
      if (agreements.length > 0) {
        throw new ApiError({
          code: "bad_request",
          message: "Agreements cannot move between Personal and Library",
        });
      }
    }
  } else if (targetRow.documentId) {
    const { document } = await import("@hvelv/db/schema");
    const agreements = await tx
      .select({ id: document.id })
      .from(document)
      .where(
        and(
          eq(document.id, targetRow.documentId),
          eq(document.organizationId, targetScope.organizationId),
          eq(document.isAgreement, true),
        ),
      )
      .limit(1);
    if (agreements.length > 0) {
      throw new ApiError({
        code: "bad_request",
        message: "Agreements cannot move between Personal and Library",
      });
    }
  }

  const position = await keyBefore(tx, targetScope, destParent, null);
  const destParentCond = (t: typeof node) =>
    destParent === null ? isNull(t.parentId) : eq(t.parentId, destParent);
  const nameKey = targetRow.nameKey;
  const conflict = await tx.query.node.findFirst({
    columns: { id: true },
    where: {
      RAW: (t) =>
        andAll(
          scopeWhere(targetScope)(t),
          eq(t.spaceType, targetScope.spaceType),
          eq(t.status, "active"),
          destParentCond(t),
          eq(t.nameKey, nameKey),
          ne(t.id, nodeId),
        ),
    },
  });
  let finalName = targetRow.name;
  if (conflict) {
    const siblings = await tx.query.node.findMany({
      columns: { id: true, nameKey: true },
      where: {
        RAW: (t) =>
          andAll(
            scopeWhere(targetScope)(t),
            eq(t.spaceType, targetScope.spaceType),
            eq(t.status, "active"),
            destParentCond(t),
          ),
      },
    });
    const takenKeys = new Set(
      siblings.filter((s) => s.id !== nodeId).map((s) => s.nameKey),
    );
    const resolved = resolveUniqueName(targetRow.name, (candidate) =>
      takenKeys.has(nameKeyOf(candidate)),
    );
    if (!resolved) throw new NodeNameConflictError(targetRow.name);
    finalName = resolved;
  }

  await tx
    .update(node)
    .set({
      spaceType: targetScope.spaceType,
      organizationId: targetScope.organizationId,
      dataRoomId: null,
      ownerId:
        targetScope.spaceType === "PERSONAL"
          ? targetScope.ownerId
          : (input.libraryOwnerId ?? null),
      parentId: destParent,
      originalParentId: null,
      position,
      indexNumber: null,
      name: finalName,
      nameKey: nameKeyOf(finalName),
      updatedAt: new Date(),
    })
    .where(eq(node.id, nodeId));

  if (descendantIds.length > 0) {
    await tx
      .update(node)
      .set({
        spaceType: targetScope.spaceType,
        organizationId: targetScope.organizationId,
        dataRoomId: null,
        ownerId:
          targetScope.spaceType === "PERSONAL"
            ? targetScope.ownerId
            : (input.libraryOwnerId ?? null),
        updatedAt: new Date(),
      })
      .where(inArray(node.id, descendantIds));
  }
}
