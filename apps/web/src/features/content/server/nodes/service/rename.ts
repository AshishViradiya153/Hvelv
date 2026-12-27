import { ApiError } from "@/lib/api/errors";

import "server-only";

import { eq, inArray, isNull, ne, sql, type DbOrTx } from "@hvelv/db";
import { node } from "@hvelv/db/schema";

import {
  isRankedNodeType,
  lockNodeParent,
  lockNodeParents,
  maybeCompact,
  nodeScopeKey,
  planSiblingMove,
  respliceRank,
  type NodeScope,
} from "@/features/content/server/nodes/ordering";
import {
  findConflictingNodeIds,
  loadConflictingNodeIds,
  scopeOfRow,
  scopeRowKey,
} from "@/features/content/server/nodes/service/helpers/batchLookups";
import { nameKeyOf } from "@/features/content/server/nodes/service/helpers/naming/nameKey";
import { chunkArray } from "@/lib/async/mapWithConcurrency";
import { andAll } from "@/lib/db/sqlPredicates";

import { NodeNameConflictError } from "./helpers/naming/nodeNameConflictError";
import { FOLDER_NAME_MESSAGE, isValidFolderName, scopeWhere } from "./shared";

export async function reorderNode(
  tx: DbOrTx,
  input: {
    scope: NodeScope;
    parentId: string | null;
    activeNodeId: string;
    overNodeId: string;
    actorId?: string | null | undefined;
  },
): Promise<void> {
  const { scope, parentId, activeNodeId, overNodeId, actorId } = input;
  if (activeNodeId === overNodeId) return;
  const plan = await planSiblingMove(
    tx,
    scope,
    parentId,
    activeNodeId,
    overNodeId,
  );
  const patch: Record<string, unknown> = {
    position: plan.position,
    updatedAt: new Date(),
  };
  if (actorId) patch["updatedBy"] = actorId;
  await tx.update(node).set(patch).where(eq(node.id, activeNodeId));
  const compacted = await maybeCompact(tx, scope, parentId, [plan.position]);
  await respliceRank(tx, scope, parentId, {
    id: activeNodeId,
    position: plan.position,
    oldRank: plan.indexNumber,
    sourceParent: parentId,
    compacted,
    ranked: isRankedNodeType(plan.nodeType),
  });
}
/** `overridden=true` freezes the name against content-name sync. */
export async function renameNode(
  tx: DbOrTx,
  input: {
    nodeId: string;
    name: string;
    overridden?: boolean | undefined;
    actorId?: string | null | undefined;
  },
): Promise<void> {
  const { nodeId, name, overridden, actorId } = input;
  const trimmed = name.trim();
  if (!trimmed)
    throw new ApiError({
      code: "bad_request",
      message: "Name cannot be empty",
    });
  const target = await tx.query.node.findFirst({
    columns: {
      id: true,
      parentId: true,
      spaceType: true,
      dataRoomId: true,
      organizationId: true,
      status: true,
      nodeType: true,
      ownerId: true,
    },
    where: { RAW: (t) => eq(t.id, nodeId) },
  });
  if (!target)
    throw new ApiError({ code: "not_found", message: "Node not found" });
  if (target.status !== "active") {
    throw new ApiError({
      code: "bad_request",
      message: "Cannot rename a trashed node; restore it first",
    });
  }
  // Folder names follow the shared invariant (no path separators, control
  // chars, or dot segments) on EVERY rename path — the generic node PATCH
  // schema lacks it and a poisoned name later breaks path-derived flows.
  if (target.nodeType === "FOLDER" && !isValidFolderName(trimmed)) {
    throw new ApiError({
      code: "bad_request",
      message: FOLDER_NAME_MESSAGE,
    });
  }
  const scope = scopeOfRow(target);
  await lockNodeParent(tx, scope, target.parentId ?? null);
  // Re-read under the parent lock: a trash that won the lock race flips
  // status after the pre-lock check above.
  const [lockedTarget] = await tx
    .select({ status: node.status, parentId: node.parentId })
    .from(node)
    .where(eq(node.id, nodeId))
    .for("update")
    .limit(1);
  if (!lockedTarget || lockedTarget.status !== "active") {
    throw new ApiError({
      code: "bad_request",
      message: "Cannot rename a trashed node; restore it first",
    });
  }
  if (lockedTarget.parentId !== target.parentId) {
    throw new ApiError({
      code: "conflict",
      message: "Node changed concurrently; retry the rename",
    });
  }
  const key = nameKeyOf(trimmed);
  const clash = await tx.query.node.findFirst({
    columns: { id: true },
    where: {
      RAW: (t) =>
        andAll(
          scopeWhere(scope)(t),
          eq(t.spaceType, scope.spaceType),
          eq(t.status, "active"),
          target.parentId === null
            ? isNull(t.parentId)
            : eq(t.parentId, target.parentId),
          eq(t.nameKey, key),
          ne(t.id, nodeId),
        ),
    },
  });
  if (clash) throw new NodeNameConflictError(trimmed);
  const updated = await tx
    .update(node)
    .set({
      name: trimmed,
      nameKey: key,
      nameOverridden: overridden ?? true,
      updatedAt: new Date(),
      updatedBy: actorId ?? null,
    })
    .where(eq(node.id, nodeId))
    .returning({ id: node.id });
  if (updated.length === 0)
    throw new ApiError({ code: "not_found", message: "Node not found" });
}
/** Sync content rename to non-overridden placements; skip on sibling name clash. */
export async function syncPlacementNames(
  tx: DbOrTx,
  input: {
    documentId: string;
    organizationId: string;
    name: string;
  },
): Promise<void> {
  const trimmed = input.name.trim();
  if (!trimmed) return;
  const nameKey = nameKeyOf(trimmed);
  const placements = await tx.query.node.findMany({
    columns: {
      id: true,
      parentId: true,
      spaceType: true,
      dataRoomId: true,
      organizationId: true,
      ownerId: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.documentId, input.documentId),
          eq(t.organizationId, input.organizationId),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.status, "active"),
          eq(t.nameOverridden, false),
        ),
    },
  });
  // Deterministic (scope,parent) lock order avoids deadlocks.
  const pairs = new Map<
    string,
    {
      scope: NodeScope;
      parent: string | null;
    }
  >();
  for (const p of placements) {
    const scope = scopeOfRow(p);
    const key = `${nodeScopeKey(scope)}:parent:${p.parentId ?? ""}`;
    if (!pairs.has(key)) pairs.set(key, { scope, parent: p.parentId });
  }
  const ordered = [...pairs.values()].sort((a, b) => {
    const ka = `${nodeScopeKey(a.scope)}:parent:${a.parent ?? ""}`;
    const kb = `${nodeScopeKey(b.scope)}:parent:${b.parent ?? ""}`;
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });
  for (const { scope, parent } of ordered) {
    await lockNodeParent(tx, scope, parent);
  }

  const parents = [...new Set(placements.map((p) => p.parentId))];
  const idsByKey = await loadConflictingNodeIds(tx, {
    organizationId: input.organizationId,
    nameKey,
    parents,
  });

  for (const p of placements) {
    const key = scopeRowKey(scopeOfRow(p), p.parentId);
    const ids = idsByKey.get(key);
    if (ids && [...ids].some((id) => id !== p.id)) continue;
    // Status predicate: a placement trashed after the snapshot (parent
    // lock acquired later) must not be renamed under its trash identity.
    await tx
      .update(node)
      .set({ name: trimmed, nameKey, updatedAt: new Date() })
      .where(andAll(eq(node.id, p.id), eq(node.status, "active")));
  }
}

/** Bulk form of syncPlacementNames: one placement scan, one lock pass and one
 *  VALUES update for every document renamed by a bulk operation. */
export async function syncPlacementNamesBulk(
  tx: DbOrTx,
  input: {
    organizationId: string;
    /** Final content name per document. */
    namesByDocumentId: ReadonlyMap<string, string>;
  },
): Promise<void> {
  const entries = [...input.namesByDocumentId]
    .map(([documentId, name]) => ({ documentId, name: name.trim() }))
    .filter((entry) => entry.name.length > 0)
    .map((entry) => ({ ...entry, nameKey: nameKeyOf(entry.name) }));
  if (entries.length === 0) return;
  const placements = await tx.query.node.findMany({
    columns: {
      id: true,
      documentId: true,
      parentId: true,
      spaceType: true,
      dataRoomId: true,
      organizationId: true,
      ownerId: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          inArray(
            t.documentId,
            entries.map((entry) => entry.documentId),
          ),
          eq(t.organizationId, input.organizationId),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.status, "active"),
          eq(t.nameOverridden, false),
        ),
    },
  });
  if (placements.length === 0) return;
  // Deterministic (scope, parent) lock order avoids deadlocks.
  const parentsByScope = new Map<
    string,
    { scope: NodeScope; parents: Set<string | null> }
  >();
  for (const placement of placements) {
    const scope = scopeOfRow(placement);
    const key = nodeScopeKey(scope);
    const group = parentsByScope.get(key) ?? { scope, parents: new Set() };
    group.parents.add(placement.parentId);
    parentsByScope.set(key, group);
  }
  for (const { scope, parents } of [...parentsByScope.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([, group]) => group)) {
    await lockNodeParents(tx, scope, [...parents]);
  }
  const nameKeyByDocument = new Map(
    entries.map((entry) => [entry.documentId, entry.nameKey] as const),
  );
  const nameByDocument = new Map(
    entries.map((entry) => [entry.documentId, entry.name] as const),
  );
  const idsByKey = await findConflictingNodeIds(tx, {
    organizationId: input.organizationId,
    nameKeys: [...new Set(entries.map((entry) => entry.nameKey))],
    parents: [...new Set(placements.map((p) => p.parentId))],
  });
  const updates: Array<{ id: string; name: string; nameKey: string }> = [];
  for (const placement of placements) {
    const documentId = placement.documentId;
    if (!documentId) continue;
    const nameKey = nameKeyByDocument.get(documentId);
    const name = nameByDocument.get(documentId);
    if (!nameKey || name === undefined) continue;
    const ids = idsByKey.get(
      `${nameKey}|${scopeRowKey(scopeOfRow(placement), placement.parentId)}`,
    );
    if (ids && [...ids].some((id) => id !== placement.id)) continue;
    updates.push({ id: placement.id, name, nameKey });
  }
  for (const chunk of chunkArray(updates, 1000)) {
    const values = sql.join(
      chunk.map(
        (row) =>
          sql`(${row.id}::uuid, ${row.name}::text, ${row.nameKey}::text)`,
      ),
      sql`, `,
    );
    await tx.execute(sql`UPDATE "node" SET
          "name" = v."name",
          "nameKey" = v."nameKey",
          "updatedAt" = now()
        FROM (VALUES ${values}) AS v("id", "name", "nameKey")
        WHERE "node"."id" = v."id" AND "node"."status" = 'active'`);
  }
}
