import { ApiError } from "@/lib/api/errors";
import { defined } from "@/lib/defined";
import type { WebhookEventPayloadOf } from "@/lib/webhooks/eventPayloads";

import "server-only";

import { generateNKeysBetween } from "fractional-indexing";

import { and, eq, inArray, sql, type DbOrTx } from "@hvelv/db";
import { document, DocumentVersion, node } from "@hvelv/db/schema";

import {
  assertDocumentUploadCap,
  assertFeatureAllowed,
} from "@/features/billing/server";
import {
  closeRank,
  isRankedNodeType,
  lockNodeParent,
  lockNodeParents,
  nodeScopeKey,
  type NodeScope,
} from "@/features/content/server/nodes/ordering";
import {
  loadActiveNameKeys,
  loadSiblingMetrics,
  scopeOfRow,
} from "@/features/content/server/nodes/service/helpers/batchLookups";
import { rowInScope } from "@/features/content/server/nodes/service/helpers/folderParent";
import { nameKeyOf } from "@/features/content/server/nodes/service/helpers/naming/nameKey";
import { MAX_TREE_DEPTH } from "@/features/content/server/nodes/service/helpers/treeDepth";
import { chunkArray } from "@/lib/async/mapWithConcurrency";
import { andAll } from "@/lib/db/sqlPredicates";
import { resolveUniqueName } from "@/lib/utils/collisionName";
import { sqlTextList } from "@/lib/utils/sql";
import {
  buildDispatchBatch,
  type Dispatch,
} from "@/lib/webhooks/buildDispatch";

import { NodeNameConflictError } from "./helpers/naming/nodeNameConflictError";
import { lockSubtreeFolders } from "./move";
import { NodeRestoreMissingError } from "./shared";

/** Soft-trash subtree; keeps parentId/position, records originalParentId. */
export async function trashNode(
  tx: DbOrTx,
  input: {
    nodeId: string;
    actorId?: string | null | undefined;
    /** Bulk callers renumber the affected parents once afterwards. */
    deferRanks?: boolean | undefined;
  },
): Promise<void> {
  const { nodeId, actorId, deferRanks = false } = input;
  const root = await tx.query.node.findFirst({
    columns: {
      dataRoomId: true,
      organizationId: true,
      spaceType: true,
      parentId: true,
      nodeType: true,
      indexNumber: true,
      status: true,
      ownerId: true,
    },
    where: { RAW: (t) => eq(t.id, nodeId) },
  });
  if (!root)
    throw new ApiError({ code: "not_found", message: "Node not found" });
  // Sections are leaf headers with permanent-destroy only: they trash and
  // restore as part of their parent folder, never as standalone roots.
  if (root.nodeType === "SECTION") {
    throw new ApiError({
      code: "bad_request",
      message: "Sections cannot be trashed directly",
    });
  }
  const scope: NodeScope = scopeOfRow(root);
  // Parent lock so concurrent trash + sibling mutations serialize.
  await lockNodeParent(tx, scope, root.parentId ?? null);
  await lockSubtreeFolders(tx, nodeId);
  // Re-read under lock: a concurrent reorder/move may have changed rank/parent; closing the stale
  // rank corrupts the sibling range, parent change means the wrong lock — fail for clean retry.
  const freshRoot = await tx.query.node.findFirst({
    columns: {
      parentId: true,
      nodeType: true,
      indexNumber: true,
      status: true,
    },
    where: { RAW: (t) => eq(t.id, nodeId) },
  });
  if (!freshRoot) {
    throw new ApiError({ code: "not_found", message: "Node not found" });
  }
  if (freshRoot.parentId !== root.parentId) {
    throw new ApiError({
      code: "conflict",
      message: "Node changed concurrently; retry the trash",
    });
  }
  if (freshRoot.status === "active" && !deferRanks) {
    await closeRank(
      tx,
      scope,
      freshRoot.parentId ?? null,
      isRankedNodeType(freshRoot.nodeType) ? freshRoot.indexNumber : null,
    );
  }
  const trashSubtree = () =>
    tx.execute(sql`WITH RECURSIVE subtree AS (
      SELECT id, "parentId", 0 AS depth FROM node WHERE id = ${nodeId}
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
      "updatedBy" = ${actorId ?? null}
    WHERE n.id IN (SELECT id FROM subtree) AND n."status" = 'active'`);
  await trashSubtree();
  // Second sweep catches writes that committed between the folder-lock snapshot
  // and the first update; anything later already held our parent row lock.
  await trashSubtree();
}
/** Pre-restore: rename rows that would 23505; mark docs overridden. */
export async function resolveRestoreNames(
  tx: DbOrTx,
  scope: NodeScope,
  restoredRootIds: string[],
): Promise<void> {
  if (restoredRootIds.length === 0) return;
  // Trashed-only: an active node parked under a trashed parent (concurrent
  // insert racing a trash) is not part of this restore.
  const subtree = await tx.execute<{
    id: string;
    parentId: string | null;
    originalParentId: string | null;
    name: string;
    nodeType: "FOLDER" | "DOCUMENT" | "SECTION";
  }>(sql`WITH RECURSIVE down AS (
      SELECT id, "parentId", "originalParentId", name, "nodeType", "status", 0 AS depth FROM node
      WHERE id IN (${sqlTextList(restoredRootIds)}) AND "status" = 'trashed'
      UNION ALL
      SELECT n.id, n."parentId", n."originalParentId", n.name, n."nodeType", n."status", d.depth + 1
      FROM node n JOIN down d ON n."parentId" = d.id
      WHERE n."status" = 'trashed' AND d.depth < ${MAX_TREE_DEPTH}
    ) SELECT id, "parentId", "originalParentId", name, "nodeType" FROM down ORDER BY depth ASC`);
  const rows = subtree.rows;
  // Clash vs post-restore parent (originalParentId), not parked parentId.
  const restoreParentOf = (r: {
    parentId: string | null;
    originalParentId: string | null;
  }): string | null => r.originalParentId ?? r.parentId;
  await lockNodeParents(tx, scope, [...new Set(rows.map(restoreParentOf))]);
  // Depth order: reserve vs active siblings and peers in this restore set.
  const restoreIds = new Set(rows.map((r) => r.id));
  const restoreParents = [...new Set(rows.map(restoreParentOf))];
  const activeByParent = await loadActiveNameKeys(tx, {
    scope,
    parents: restoreParents,
    excludeIds: [...restoreIds],
  });
  const claimedByParent = new Map<string, Set<string>>();
  const renames: Array<{
    id: string;
    name: string;
    nameKey: string;
    override: boolean;
  }> = [];
  for (const row of rows) {
    const restoreParentId = restoreParentOf(row);
    const parentKey = restoreParentId ?? "";
    const claimed = claimedByParent.get(parentKey) ?? new Set<string>();
    claimedByParent.set(parentKey, claimed);
    let finalName = row.name;
    let finalNameKey = nameKeyOf(finalName);
    const isNameKeyTaken = (nameKey: string): boolean =>
      claimed.has(nameKey) ||
      Boolean(activeByParent.get(parentKey)?.has(nameKey));
    if (isNameKeyTaken(finalNameKey)) {
      const resolved = resolveUniqueName(row.name, (candidate) =>
        isNameKeyTaken(nameKeyOf(candidate)),
      );
      if (!resolved) throw new NodeNameConflictError(row.name);
      finalName = resolved;
      finalNameKey = nameKeyOf(finalName);
    }
    claimed.add(finalNameKey);
    if (finalName === row.name && nameKeyOf(row.name) === finalNameKey)
      continue;
    renames.push({
      id: row.id,
      name: finalName,
      nameKey: finalNameKey,
      override: row.nodeType === "DOCUMENT",
    });
  }
  // One VALUES-batched UPDATE per chunk (was one statement per renamed row).
  for (const chunk of chunkArray(renames, 1000)) {
    const values = sql.join(
      chunk.map(
        (r) =>
          sql`(${r.id}::uuid, ${r.name}::text, ${r.nameKey}::text, ${r.override}::boolean)`,
      ),
      sql`, `,
    );
    await tx.execute(sql`
      UPDATE "node" n
      SET "name" = v."name",
          "nameKey" = v."nameKey",
          "nameOverridden" = CASE WHEN v."override" THEN true ELSE n."nameOverridden" END,
          "updatedAt" = now()
      FROM (VALUES ${values}) AS v("id", "name", "nameKey", "override")
      WHERE n."id" = v."id"
    `);
  }
}

export async function restoreNode(
  tx: DbOrTx,
  input: {
    nodeId: string;
    actorId?: string | null | undefined;
    /** Personal trash is per-user and recoverable on every plan. */
    skipTrashRecoveryGate?: boolean | undefined;
    /** Caller already charged the document cap for this batch. */
    skipUploadCapCheck?: boolean | undefined;
  },
): Promise<void> {
  await restoreNodes(tx, {
    nodeIds: [input.nodeId],
    actorId: input.actorId,
    skipTrashRecoveryGate: input.skipTrashRecoveryGate,
    skipUploadCapCheck: input.skipUploadCapCheck,
  });
}

/** Bulk restore: shares the subtree walk, parent lock set and cap charge
 *  across roots, then re-runs the same activate statement per root. */
export async function restoreNodes(
  tx: DbOrTx,
  input: {
    nodeIds: string[];
    actorId?: string | null | undefined;
    /** Personal trash is per-user and recoverable on every plan. */
    skipTrashRecoveryGate?: boolean | undefined;
    /** Caller already charged the document cap for this batch. */
    skipUploadCapCheck?: boolean | undefined;
  },
): Promise<void> {
  const {
    actorId,
    skipTrashRecoveryGate = false,
    skipUploadCapCheck = false,
  } = input;
  const rootIds = [...new Set(input.nodeIds)];
  if (rootIds.length === 0) return;
  const roots = await tx.query.node.findMany({
    columns: {
      id: true,
      dataRoomId: true,
      organizationId: true,
      spaceType: true,
      nodeType: true,
      ownerId: true,
    },
    where: { RAW: (t) => inArray(t.id, rootIds) },
  });
  if (roots.length !== rootIds.length) {
    throw new ApiError({ code: "not_found", message: "Node not found" });
  }
  const rootById = new Map(roots.map((r) => [r.id, r]));
  const orderedRoots = rootIds.map((id) => defined(rootById.get(id)));
  const rootOrder = new Map(rootIds.map((id, i) => [id, i]));
  const scope: NodeScope = scopeOfRow(defined(orderedRoots[0]));
  // Mixed scopes keep the per-root path: locks and filters are per space.
  if (
    orderedRoots.some(
      (r) => nodeScopeKey(scopeOfRow(r)) !== nodeScopeKey(scope),
    )
  ) {
    for (const id of rootIds) {
      await restoreNode(tx, {
        nodeId: id,
        actorId,
        skipTrashRecoveryGate,
        skipUploadCapCheck,
      });
    }
    return;
  }
  // Sections restore standalone like folders (type-generic walk below).
  // Trash restore is Pro-gated on the write path too (API callers).
  if (!skipTrashRecoveryGate) {
    await assertFeatureAllowed(
      scope.organizationId,
      "trashRecovery",
      "Restoring from trash requires Pro. Upgrade to restore items from trash.",
    );
  }
  // Move colliding positions before activate (unique covers active only).
  type SubRow = {
    id: string;
    parentId: string | null;
    originalParentId: string | null;
    position: string;
    status: string;
    nodeType: "FOLDER" | "DOCUMENT" | "SECTION";
    spaceType: "LIBRARY" | "DATAROOM" | "PERSONAL";
    dataRoomId: string | null;
    ownerId: string | null;
    documentId: string | null;
    root: string;
  };
  const { rows: subRows } =
    await tx.execute<SubRow>(sql`WITH RECURSIVE subtree AS (
      SELECT id, "parentId", "originalParentId", "position", "status", "nodeType", "spaceType", "dataRoomId", "ownerId", "documentId", 0 AS depth, id AS root FROM node WHERE id IN (${sqlTextList(rootIds)})
      UNION ALL
      SELECT n.id, n."parentId", n."originalParentId", n."position", n."status", n."nodeType", n."spaceType", n."dataRoomId", n."ownerId", n."documentId", s.depth + 1, s.root FROM node n JOIN subtree s ON n."parentId" = s.id
      WHERE s.depth < ${MAX_TREE_DEPTH}
    ) SELECT id, "parentId", "originalParentId", "position", "status", "nodeType", "spaceType", "dataRoomId", "ownerId", "documentId", root FROM subtree`);
  // A row reachable from several roots belongs to the first one: that is
  // the order the per-root loop used to visit it in.
  const subById = new Map<string, SubRow>();
  for (const row of subRows) {
    const prev = subById.get(row.id);
    if (
      !prev ||
      defined(rootOrder.get(row.root)) < defined(rootOrder.get(prev.root))
    ) {
      subById.set(row.id, row);
    }
  }
  const subList = [...subById.values()];
  const subIds = new Set(subList.map((r) => r.id));
  const restoreParentOf = (subRow: SubRow): string | null =>
    subRow.originalParentId ?? subRow.parentId;
  // External restore parents are soft refs; in-subtree ones activate together.
  const externalParents = new Set<string>();
  for (const r of subList) {
    if (r.status !== "trashed") continue;
    const rp = restoreParentOf(r);
    if (rp != null && !subIds.has(rp)) externalParents.add(rp);
  }
  await lockNodeParents(tx, scope, [
    ...new Set([...subList.map(restoreParentOf), ...rootIds]),
  ]);
  // Checked under row locks so a concurrently trashed parent aborts the restore.
  // Id order keeps concurrent restores from locking the same rows crosswise.
  const parentIds = [...externalParents].sort();
  const lockedParents =
    parentIds.length > 0
      ? await tx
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
          .where(inArray(node.id, parentIds))
          .orderBy(node.id)
          .for("update")
      : [];
  const lockedById = new Map(
    lockedParents.map((parent) => [parent.id, parent]),
  );
  for (const parentId of parentIds) {
    const lockedParent = lockedById.get(parentId);
    if (!lockedParent || lockedParent.nodeType !== "FOLDER") {
      throw new NodeRestoreMissingError();
    }
    if (lockedParent.status !== "active") {
      throw new NodeRestoreMissingError(
        "Cannot restore: original parent folder is in trash. Restore the parent folder first.",
      );
    }
    if (!rowInScope(scope, lockedParent)) {
      throw new NodeRestoreMissingError(
        "Cannot restore: original parent belongs to a different space",
      );
    }
  }
  // Restoring re-activates trashed document placements: charge the
  // document cap for every DOCUMENT in the subtree being restored, so
  // single-node restores cannot bypass the cap the bulk path enforces.
  if (!skipUploadCapCheck) {
    const trashedDocumentCount = new Set(
      subList
        .filter((r) => r.status === "trashed" && r.nodeType === "DOCUMENT")
        // One activation per unique placement identity, not per duplicate row.
        .map(
          (r) =>
            `${r.spaceType}:${r.dataRoomId ?? ""}:${r.ownerId ?? ""}:${r.documentId ?? ""}`,
        ),
    ).size;
    if (trashedDocumentCount > 0) {
      await assertDocumentUploadCap(
        tx,
        scope.organizationId,
        scope.spaceType === "DATAROOM"
          ? { dataRoomId: scope.dataRoomId, libraryVisible: false }
          : { dataRoomId: null, libraryVisible: true },
        trashedDocumentCount,
      );
    }
  }
  // Fresh trailing key per trashed row; old relative order preserved. Root
  // order first keeps the batch identical to the old per-root loop.
  const trashed = subList
    .filter((r) => r.status === "trashed")
    .sort((a, b) => {
      const byRoot =
        defined(rootOrder.get(a.root)) - defined(rootOrder.get(b.root));
      if (byRoot !== 0) return byRoot;
      return a.position < b.position ? -1 : a.position > b.position ? 1 : 0;
    });
  const restoreParents = [...new Set(trashed.map(restoreParentOf))];
  const metricsByParent = await loadSiblingMetrics(tx, {
    scope,
    parents: restoreParents,
  });
  const positionPatches: Array<{
    id: string;
    position: string;
    indexNumber: number | null;
    touchIndex: boolean;
  }> = [];
  for (const trashedRow of trashed) {
    const restoreParentId = restoreParentOf(trashedRow);
    const parentKey = restoreParentId ?? "";
    const metrics = metricsByParent.get(parentKey) ?? {
      position: null,
      maxIndexNumber: 0,
    };
    const fresh = defined(generateNKeysBetween(metrics.position, null, 1)[0]);
    metrics.position = fresh;
    metricsByParent.set(parentKey, metrics);
    let indexNumber: number | null = null;
    let touchIndex = false;
    if (
      scope.spaceType === "DATAROOM" &&
      isRankedNodeType(trashedRow.nodeType)
    ) {
      const next = metrics.maxIndexNumber + 1;
      indexNumber = next;
      touchIndex = true;
      metrics.maxIndexNumber = next;
    } else if (scope.spaceType === "DATAROOM") {
      touchIndex = true;
    }
    positionPatches.push({
      id: trashedRow.id,
      position: fresh,
      indexNumber,
      touchIndex,
    });
  }
  for (const chunk of chunkArray(positionPatches, 1000)) {
    const values = sql.join(
      chunk.map(
        (r) =>
          sql`(${r.id}::uuid, ${r.position}::text, ${r.indexNumber}::integer, ${r.touchIndex}::boolean)`,
      ),
      sql`, `,
    );
    await tx.execute(sql`
      UPDATE "node" n
      SET "position" = v."position",
          "indexNumber" = CASE WHEN v."touch" THEN v."indexNumber" ELSE n."indexNumber" END,
          "updatedAt" = now()
      FROM (VALUES ${values}) AS v("id", "position", "indexNumber", "touch")
      WHERE n."id" = v."id"
    `);
  }
  // Per root, in caller order: the duplicate-placement guard is scoped to
  // the root's own subtree, so one union statement could activate a
  // different duplicate than the old sequential loop did.
  for (const rootId of rootIds) {
    await tx.execute(sql`WITH RECURSIVE subtree AS (
      SELECT id, 0 AS depth FROM node WHERE id = ${rootId}
      UNION ALL
      SELECT n.id, s.depth + 1 FROM node n JOIN subtree s ON n."parentId" = s.id
      WHERE s.depth < ${MAX_TREE_DEPTH}
    )
    UPDATE node n SET
      "status" = 'active',
      "deletedAt" = NULL,
      "parentId" = COALESCE(n."originalParentId", n."parentId"),
      "originalParentId" = NULL,
      "updatedAt" = now(),
      "updatedBy" = ${actorId ?? null}
    WHERE n.id IN (SELECT id FROM subtree)
      AND n."status" = 'trashed'
      -- One active placement per document identity (partial unique indexes):
      -- keep duplicates trashed when a counterpart is already active or a
      -- lower-id duplicate in this subtree activates first.
      AND NOT (
        n."nodeType" = 'DOCUMENT'
        AND EXISTS (
          SELECT 1 FROM node m
          WHERE m."nodeType" = 'DOCUMENT'
            AND m."documentId" = n."documentId"
            AND m."spaceType" = n."spaceType"
            AND (
              m."status" = 'active'
              OR (
                m."status" = 'trashed'
                AND m.id < n.id
                AND m.id IN (SELECT id FROM subtree)
              )
            )
            AND (
              n."spaceType" = 'LIBRARY'
              OR (n."spaceType" = 'PERSONAL' AND m."ownerId" = n."ownerId")
              OR (n."spaceType" = 'DATAROOM' AND m."dataRoomId" = n."dataRoomId")
            )
        )
      )`);
  }
}

export async function permanentDeleteNode(
  tx: DbOrTx,
  input: {
    nodeId: string;
  },
): Promise<void> {
  const { nodeId } = input;
  const root = await tx.query.node.findFirst({
    columns: {
      id: true,
      parentId: true,
      spaceType: true,
      dataRoomId: true,
      organizationId: true,
      status: true,
      nodeType: true,
      indexNumber: true,
      ownerId: true,
    },
    where: { RAW: (t) => eq(t.id, nodeId) },
  });
  if (!root) return;
  const scope = scopeOfRow(root);
  const parentId = root.parentId ?? null;
  await lockNodeParent(tx, scope, parentId);
  if (root.status === "active") {
    await closeRank(
      tx,
      scope,
      parentId,
      isRankedNodeType(root.nodeType) ? root.indexNumber : null,
    );
  }
  await tx.execute(sql`WITH RECURSIVE subtree AS (
      SELECT id, 0 AS depth FROM node WHERE id = ${nodeId}
      UNION ALL
      SELECT n.id, s.depth + 1 FROM node n JOIN subtree s ON n."parentId" = s.id
      WHERE s.depth < ${MAX_TREE_DEPTH}
    )
    DELETE FROM node WHERE id IN (SELECT id FROM subtree)`);
}
/** Batch permanent delete for a pre-locked, pre-verified trashed set
 * (single scope). Mirrors per-node payloads exactly; emission covers
 * every doomed node (the old loop skipped folder descendants). */
export async function permanentDeleteNodesTx(
  tx: DbOrTx,
  args: {
    organizationId: string;
    nodeIds: string[];
    scope: NodeScope;
    userId?: string | null | undefined;
  },
): Promise<Dispatch[]> {
  const { organizationId, scope, userId } = args;
  const nodeIds = [...new Set(args.nodeIds)];
  if (nodeIds.length === 0) return [];

  const snapshot = await tx.query.node.findMany({
    orderBy: (t) => [t.id],
    columns: {
      id: true,
      name: true,
      nodeType: true,
      spaceType: true,
      documentId: true,
      dataRoomId: true,
      parentId: true,
    },
    where: {
      RAW: (t) =>
        andAll(inArray(t.id, nodeIds), eq(t.organizationId, organizationId)),
    },
  });
  if (snapshot.length === 0) return [];

  const docNodeIds: string[] = [];
  const folderIds: string[] = [];
  const documentIds: string[] = [];
  for (const row of snapshot) {
    if (row.nodeType === "FOLDER") {
      folderIds.push(row.id);
    } else if (
      row.nodeType === "DOCUMENT" &&
      (row.spaceType === "LIBRARY" || row.spaceType === "DATAROOM") &&
      row.documentId
    ) {
      docNodeIds.push(row.id);
      documentIds.push(row.documentId);
    }
  }

  const [docRows, primaryRows] = await Promise.all([
    documentIds.length > 0
      ? tx.query.document.findMany({
          columns: {
            id: true,
            description: true,
            ownerId: true,
            isArchived: true,
            downloadOnly: true,
          },
          where: {
            RAW: (t) =>
              andAll(
                inArray(t.id, documentIds),
                eq(t.organizationId, organizationId),
              ),
          },
        })
      : Promise.resolve([]),
    documentIds.length > 0
      ? tx
          .select({
            documentId: DocumentVersion.documentId,
            id: DocumentVersion.id,
            versionNumber: DocumentVersion.versionNumber,
          })
          .from(DocumentVersion)
          .innerJoin(document, eq(DocumentVersion.documentId, document.id))
          .where(
            and(
              inArray(DocumentVersion.documentId, documentIds),
              eq(DocumentVersion.isPrimary, true),
              eq(document.organizationId, organizationId),
            ),
          )
      : Promise.resolve([]),
  ]);
  const docById = new Map(docRows.map((d) => [d.id, d]));
  const primaryByDoc = new Map(
    primaryRows.map((r) => [
      r.documentId,
      { id: r.id, versionNumber: r.versionNumber },
    ]),
  );

  const documentPayloads: Array<
    WebhookEventPayloadOf<"document", "permanently_deleted">
  > = [];
  const folderPayloads: Array<
    WebhookEventPayloadOf<"folder", "permanently_deleted">
  > = [];
  for (const row of snapshot) {
    if (row.nodeType === "FOLDER") {
      if (row.spaceType === "PERSONAL") continue;
      folderPayloads.push({
        organization_id: organizationId,
        folder: {
          id: row.id,
          node_id: row.id,
          name: row.name,
          parent_id: row.parentId ?? null,
        },
      });
    } else if (
      row.nodeType === "DOCUMENT" &&
      (row.spaceType === "LIBRARY" || row.spaceType === "DATAROOM") &&
      row.documentId
    ) {
      const doc = docById.get(row.documentId);
      documentPayloads.push({
        organization_id: organizationId,
        document: {
          id: row.documentId,
          node_id: row.id,
          name: row.name,
          ...(doc
            ? {
                description: doc.description,
                owner_id: doc.ownerId,
                is_archived: doc.isArchived,
                download_only: doc.downloadOnly,
              }
            : {}),
          ...(row.dataRoomId != null ? { dataroom_id: row.dataRoomId } : {}),
          primary_version: primaryByDoc.get(row.documentId) ?? null,
        },
      });
    }
  }

  // Parent advisories immediately after the snapshot (still after the
  // callers' row locks): one sorted unnest statement minimizing the
  // rows→advisory window the per-node loop also had.
  await lockNodeParents(tx, scope, [
    ...new Set(snapshot.map((r) => r.parentId ?? null)),
  ]);

  // Sequential on the single tx connection (parallel calls would only
  // queue on the driver; order stays deterministic document→folder).
  const documentDispatches = await buildDispatchBatch({
    tx,
    organizationId,
    operation: { object: "document", action: "permanently_deleted" },
    payloads: documentPayloads,
    userId,
  });
  const folderDispatches = await buildDispatchBatch({
    tx,
    organizationId,
    operation: { object: "folder", action: "permanently_deleted" },
    payloads: folderPayloads,
    userId,
  });

  if (docNodeIds.length > 0) {
    await tx.delete(node).where(inArray(node.id, docNodeIds));
  }
  if (folderIds.length > 0) {
    const seeds = sql.join(
      folderIds.map((id) => sql`(${id}::uuid)`),
      sql`, `,
    );
    await tx.execute(sql`WITH RECURSIVE subtree AS (
      SELECT id, 0 AS depth FROM node WHERE id IN (${seeds})
      UNION ALL
      SELECT n.id, s.depth + 1 FROM node n JOIN subtree s ON n."parentId" = s.id
      WHERE s.depth < ${MAX_TREE_DEPTH}
    )
    DELETE FROM node WHERE id IN (SELECT id FROM subtree)`);
  }

  // Unclassified rows (SECTION/PERSONAL-doc) fall back to the single-node
  // path - never silently skip a delete (oracle parity). Most were already
  // removed with a folder ancestor: re-check them in one query first.
  const classified = new Set([...docNodeIds, ...folderIds]);
  const unclassified = snapshot
    .filter((row) => !classified.has(row.id))
    .map((row) => row.id);
  const stillThere =
    unclassified.length > 0
      ? await tx.query.node.findMany({
          columns: { id: true },
          where: { RAW: (t) => inArray(t.id, unclassified) },
          orderBy: (t) => [t.id],
        })
      : [];
  for (const row of stillThere) {
    await permanentDeleteNode(tx, { nodeId: row.id });
  }

  return [...documentDispatches, ...folderDispatches];
}
