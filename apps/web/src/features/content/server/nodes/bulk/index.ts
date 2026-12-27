import { ApiError } from "@/lib/api/errors";
import { defined } from "@/lib/defined";

import "server-only";

import { eq, inArray, isNull, sql, type DbOrTx } from "@hvelv/db";
import { node, nodeTag } from "@hvelv/db/schema";
import { MAX_TAGS_PER_ENTITY } from "@hvelv/shared/api/schemas/v1-writes";

import {
  assignInsertedRanks,
  batchKeys,
  lockNodeParents,
  maybeCompact,
  nodeScopeWhere,
  type NodeScope,
} from "@/features/content/server/nodes/ordering";
import { lockAndAssertFolderParents } from "@/features/content/server/nodes/service/helpers/folderParent";
import { nameKeyOf } from "@/features/content/server/nodes/service/helpers/naming/nameKey";
import { MAX_TREE_DEPTH } from "@/features/content/server/nodes/service/helpers/treeDepth";
import {
  FOLDER_NAME_MESSAGE,
  isValidFolderName,
  loadParentDepths,
} from "@/features/content/server/nodes/service/shared";
import {
  groupItemsByDepth,
  sortFoldersByDepth,
  type DepthSortableFolder,
} from "@/features/datarooms/server";
import { allocateNameSlots } from "@/features/folders/server";
import { assertTagsInOrgTx, lockTagsTx } from "@/features/tags/server";
import { chunkArray } from "@/lib/async/mapWithConcurrency";
import type { FolderDbStatus } from "@/lib/constants";
import { andAll } from "@/lib/db/sqlPredicates";

const ROOT_KEY = "__root__";
const CHUNK = 500;
type BulkFolderNode<TKey extends string = string> = {
  key: TKey;
  parentId: string | null;
  /** Auto-renamed on sibling clash. */
  name: string;
  nodeType?: "FOLDER" | "SECTION" | undefined;
};
type CreatedFolderNode<TKey extends string = string> = {
  key: TKey;
  id: string;
  name: string;
  parentId: string | null;
};
type BulkFolderNodeFailure<TKey extends string = string> = {
  key: TKey;
  error: string;
};
export type FolderNodes<TKey extends string = string> = {
  created: CreatedFolderNode<TKey>[];
  failed: BulkFolderNodeFailure<TKey>[];
};
export type FolderNodesOptions<TKey extends string = string> = {
  scope: NodeScope;
  folders: BulkFolderNode<TKey>[];
  status?: FolderDbStatus | undefined;
  actorId?: string | null | undefined;
  uploadedByViewerId?: string | null | undefined;
  tagIds?: string[] | undefined;
  /** Skip locking when caller already holds parent locks. */
  parentsLocked?: boolean | undefined;
  intoSectionId?: string | null | undefined;
};
export async function createFolderNodesBulk<TKey extends string = string>(
  tx: DbOrTx,
  params: FolderNodesOptions<TKey>,
): Promise<FolderNodes<TKey>> {
  const status = params.status ?? "active";
  const result: FolderNodes<TKey> = {
    created: [],
    failed: [],
  };
  if (params.folders.length === 0) return result;
  const byParent = new Map<string, BulkFolderNode<TKey>[]>();
  for (const folder of params.folders) {
    const key = folder.parentId ?? ROOT_KEY;
    const arr = byParent.get(key) ?? [];
    arr.push(folder);
    byParent.set(key, arr);
  }
  if (!params.parentsLocked) {
    const parents = [...new Set(params.folders.map((f) => f.parentId ?? null))];
    await lockNodeParents(tx, params.scope, parents);
  }
  // Tag assignment locks + validates inside this tx (same contract as the
  // single-folder creators): foreign or deleted-now tag ids must reject
  // the whole bulk create, never silently bind another org's taxonomy.
  const tagIds = [
    ...new Set((params.tagIds ?? []).filter((id) => typeof id === "string")),
  ];
  if (tagIds.length > MAX_TAGS_PER_ENTITY) {
    throw new ApiError({
      code: "bad_request",
      message: "Too many tags",
    });
  }
  if (tagIds.length > 0) {
    await assertTagsInOrgTx(tx, params.scope.organizationId, tagIds);
  }
  // Row-lock parents (id order) before asserting: a concurrent trash of
  // an intermediate parent must serialize against the insert, not lose
  // to a plain SELECT and park an active child under a trashed folder.
  const parentIdsToLock = [...byParent.keys()]
    .filter((k) => k !== ROOT_KEY)
    .sort();
  await lockAndAssertFolderParents(tx, params.scope, parentIdsToLock, status);
  const parentIds = [...byParent.keys()].filter((k) => k !== ROOT_KEY);
  const siblings = await loadActiveSiblings(tx, params.scope, {
    parentIds,
    includeRoot: byParent.has(ROOT_KEY),
    status,
  });
  const usedNamesByParent = new Map<string, Set<string>>();
  for (const s of siblings) {
    const key = s.parentId ?? ROOT_KEY;
    const set = usedNamesByParent.get(key) ?? new Set<string>();
    set.add(nameKeyOf(s.name));
    usedNamesByParent.set(key, set);
  }
  type Insert = {
    item: BulkFolderNode<TKey>;
    finalName: string;
    parentId: string | null;
  };
  const inserts: Insert[] = [];
  // Absolute depth guard (parity with single create): rows placed past
  // the walk cap become invisible to trash/delete/counts. One seeded
  // recursion resolves every parent's depth.
  const depthByParent = await loadParentDepths(tx, parentIds);
  for (const [pkey, group] of byParent) {
    const parentId = pkey === ROOT_KEY ? null : pkey;
    if (parentId && (depthByParent.get(parentId) ?? 0) + 1 > MAX_TREE_DEPTH) {
      for (const item of group) {
        result.failed.push({
          key: item.key,
          error: `Folder nesting cannot exceed ${MAX_TREE_DEPTH} levels`,
        });
      }
      continue;
    }
    const used = usedNamesByParent.get(pkey) ?? new Set<string>();
    usedNamesByParent.set(pkey, used);
    // Folder-name invariant (parity with create/rename): invalid names
    // fail per-item instead of entering path-derived flows.
    const validGroup = group.filter((item) => {
      if (isValidFolderName(item.name.trim())) return true;
      result.failed.push({ key: item.key, error: FOLDER_NAME_MESSAGE });
      return false;
    });
    const slotRows = allocateNameSlots(
      validGroup.map((g) => g.name.trim()),
      used,
    );
    validGroup.forEach((item, index) => {
      const row = slotRows[index];
      if (!row?.ok) {
        result.failed.push({
          key: item.key,
          error:
            row && "error" in row && row.error
              ? row.error
              : "Too many folders with similar names",
        });
        return;
      }
      inserts.push({ item, finalName: row.slot.finalName, parentId });
    });
  }
  if (inserts.length === 0) return result;
  const byParentCount = new Map<string | null, number>();
  for (const insert of inserts) {
    const key = insert.parentId ?? null;
    byParentCount.set(key, (byParentCount.get(key) ?? 0) + 1);
  }
  const keysByParent = await batchKeys(tx, params.scope, byParentCount, {
    intoSectionId: params.intoSectionId,
  });
  const isRoom = params.scope.spaceType === "DATAROOM";
  const nextPos = new Map<string | null, number>();
  const values = inserts.map((insert) => {
    const parentKey = insert.parentId ?? null;
    const index = nextPos.get(parentKey) ?? 0;
    nextPos.set(parentKey, index + 1);
    return {
      organizationId: params.scope.organizationId,
      spaceType: params.scope.spaceType,
      dataRoomId:
        params.scope.spaceType === "DATAROOM" ? params.scope.dataRoomId : null,
      nodeType: insert.item.nodeType ?? "FOLDER",
      documentId: null,
      parentId: insert.parentId,
      name: insert.finalName,
      nameKey: nameKeyOf(insert.finalName),
      nameOverridden: false,
      position: defined(defined(keysByParent.get(parentKey))[index]),
      indexNumber: null,
      status,
      deletedAt: status === "trashed" ? new Date() : null,
      ownerId:
        params.scope.spaceType === "PERSONAL"
          ? params.scope.ownerId
          : (params.actorId ?? null),
      createdBy: params.actorId ?? null,
      uploadedByViewerId: params.uploadedByViewerId ?? null,
    };
  });
  const inserted: Array<{
    id: string;
    name: string;
    parentId: string | null;
  }> = [];
  for (const valuesChunk of chunkArray(values, CHUNK)) {
    const chunk = await tx.insert(node).values(valuesChunk).returning({
      id: node.id,
      name: node.name,
      parentId: node.parentId,
    });
    inserted.push(...chunk);
  }
  if (tagIds.length > 0 && inserted.length > 0) {
    await tx
      .insert(nodeTag)
      .values(
        inserted.flatMap((row) =>
          tagIds.map((tagId) => ({ nodeId: row.id, tagId })),
        ),
      );
  }
  if (isRoom && status === "active") {
    await spliceBulkRanks(tx, params.scope, inserted, inserts, values);
  }
  const insertByKey = new Map<string, (typeof inserts)[number]>();
  for (const ins of inserts) {
    insertByKey.set(
      `${ins.parentId ?? "__root__"}:${nameKeyOf(ins.finalName)}`,
      ins,
    );
  }
  inserted.forEach((row, index) => {
    const mapKey = `${row.parentId ?? "__root__"}:${nameKeyOf(row.name)}`;
    const insert = insertByKey.get(mapKey) ?? defined(inserts[index]);
    if (insertByKey.has(mapKey)) insertByKey.delete(mapKey);
    result.created.push({
      key: insert.item.key,
      id: row.id,
      name: row.name,
      parentId: row.parentId,
    });
  });
  return result;
}
async function spliceBulkRanks(
  tx: DbOrTx,
  scope: NodeScope,
  inserted: Array<{
    id: string;
  }>,
  inserts: Array<{
    parentId: string | null;
  }>,
  values: Array<{
    position: string;
  }>,
): Promise<void> {
  const placedByParent = new Map<
    string | null,
    Array<{
      id: string;
      position: string;
    }>
  >();
  inserted.forEach((row, index) => {
    const parentId = defined(inserts[index]).parentId;
    const list = placedByParent.get(parentId) ?? [];
    list.push({ id: row.id, position: defined(values[index]).position });
    placedByParent.set(parentId, list);
  });
  for (const [parentId, placed] of placedByParent) {
    const compacted = await maybeCompact(
      tx,
      scope,
      parentId,
      placed.map((p) => p.position),
    );
    if (!compacted) {
      await assignInsertedRanks(tx, scope, parentId, placed);
    }
  }
}
async function loadActiveSiblings(
  tx: DbOrTx,
  scope: NodeScope,
  opts: {
    parentIds: string[];
    includeRoot: boolean;
    status: FolderDbStatus;
  },
): Promise<
  Array<{
    id: string;
    name: string;
    parentId: string | null;
  }>
> {
  return tx.query.node.findMany({
    columns: { id: true, name: true, parentId: true },
    where: {
      RAW: (t) => {
        const scopeCond = nodeScopeWhere(t, scope);
        const parentConds = [];
        if (opts.includeRoot) parentConds.push(isNull(t.parentId));
        if (opts.parentIds.length > 0) {
          parentConds.push(inArray(t.parentId, opts.parentIds));
        }
        if (parentConds.length === 0) {
          return sql`false`;
        }
        // Name uniqueness is cross-type.
        return andAll(
          scopeCond,
          eq(t.status, opts.status),
          parentConds.length === 1
            ? defined(parentConds[0])
            : sql`(${parentConds[0]} OR ${parentConds[1]})`,
        );
      },
    },
  });
}
type BulkDocumentNode<TKey extends string = string> = {
  key: TKey;
  parentId: string | null;
  /** Final name; caller must unique it among siblings + batch under lock. */
  name: string;
  documentId: string;
};
type CreatedDocumentNode<TKey extends string = string> = {
  key: TKey;
  id: string;
  name: string;
  parentId: string | null;
  documentId: string;
};
type BulkDocumentNodeFailure<TKey extends string = string> = {
  key: TKey;
  error: string;
};
export type DocumentNodes<TKey extends string = string> = {
  created: CreatedDocumentNode<TKey>[];
  failed: BulkDocumentNodeFailure<TKey>[];
};
export type DocumentNodesOptions<TKey extends string = string> = {
  scope: NodeScope;
  documents: BulkDocumentNode<TKey>[];
  actorId?: string | null | undefined;
  parentsLocked?: boolean | undefined;
  intoSectionId?: string | null | undefined;
};
export async function createDocumentNodesBulk<TKey extends string = string>(
  tx: DbOrTx,
  params: DocumentNodesOptions<TKey>,
): Promise<DocumentNodes<TKey>> {
  const result: DocumentNodes<TKey> = {
    created: [],
    failed: [],
  };
  if (params.documents.length === 0) return result;
  for (const item of params.documents) {
    if (!item.documentId) {
      result.failed.push({
        key: item.key,
        error: "Document nodes require a documentId",
      });
    }
  }
  const docs = params.documents.filter((d) => Boolean(d.documentId));
  if (docs.length === 0) return result;
  const byParent = new Map<string, BulkDocumentNode<TKey>[]>();
  for (const doc of docs) {
    const key = doc.parentId ?? ROOT_KEY;
    const arr = byParent.get(key) ?? [];
    arr.push(doc);
    byParent.set(key, arr);
  }
  if (!params.parentsLocked) {
    const parents = [...new Set(docs.map((d) => d.parentId ?? null))];
    await lockNodeParents(tx, params.scope, parents);
  }
  // Row-lock parents (id order) before asserting, mirroring folder bulk:
  // a concurrent trash must serialize against the insert, not lose to a
  // plain SELECT and park an active child under a trashed folder.
  const parentIds = [...byParent.keys()].filter((k) => k !== ROOT_KEY);
  await lockAndAssertFolderParents(tx, params.scope, parentIds, "active");
  const siblings = await loadActiveSiblings(tx, params.scope, {
    parentIds,
    includeRoot: byParent.has(ROOT_KEY),
    status: "active",
  });
  const usedNamesByParent = new Map<string, Set<string>>();
  for (const s of siblings) {
    const key = s.parentId ?? ROOT_KEY;
    const set = usedNamesByParent.get(key) ?? new Set<string>();
    set.add(nameKeyOf(s.name));
    usedNamesByParent.set(key, set);
  }
  type Insert = {
    item: BulkDocumentNode<TKey>;
    finalName: string;
    parentId: string | null;
  };
  const inserts: Insert[] = [];
  // Absolute depth guard (parity with single create): rows placed past
  // the walk cap become invisible to trash/delete/counts. One seeded
  // recursion resolves every parent's depth.
  const depthByParent = await loadParentDepths(tx, parentIds);
  for (const [pkey, group] of byParent) {
    const parentId = pkey === ROOT_KEY ? null : pkey;
    if (parentId && (depthByParent.get(parentId) ?? 0) + 1 > MAX_TREE_DEPTH) {
      for (const item of group) {
        result.failed.push({
          key: item.key,
          error: `Folder nesting cannot exceed ${MAX_TREE_DEPTH} levels`,
        });
      }
      continue;
    }
    const used = usedNamesByParent.get(pkey) ?? new Set<string>();
    usedNamesByParent.set(pkey, used);
    for (const item of group) {
      const trimmed = item.name.trim();
      const nk = nameKeyOf(trimmed);
      if (!nk) {
        result.failed.push({ key: item.key, error: "Name is required" });
        continue;
      }
      if (used.has(nk)) {
        result.failed.push({
          key: item.key,
          error: `An item named "${trimmed}" already exists in this location`,
        });
        continue;
      }
      used.add(nk);
      inserts.push({ item, finalName: trimmed, parentId });
    }
  }
  if (inserts.length === 0) return result;
  const byParentCount = new Map<string | null, number>();
  for (const insert of inserts) {
    const key = insert.parentId ?? null;
    byParentCount.set(key, (byParentCount.get(key) ?? 0) + 1);
  }
  const keysByParent = await batchKeys(tx, params.scope, byParentCount, {
    intoSectionId: params.intoSectionId,
  });
  const nextPos = new Map<string | null, number>();
  const values = inserts.map((insert) => {
    const parentKey = insert.parentId ?? null;
    const index = nextPos.get(parentKey) ?? 0;
    nextPos.set(parentKey, index + 1);
    return {
      organizationId: params.scope.organizationId,
      spaceType: params.scope.spaceType,
      dataRoomId:
        params.scope.spaceType === "DATAROOM" ? params.scope.dataRoomId : null,
      nodeType: "DOCUMENT" as const,
      documentId: insert.item.documentId,
      parentId: insert.parentId,
      name: insert.finalName,
      nameKey: nameKeyOf(insert.finalName),
      nameOverridden: false,
      position: defined(defined(keysByParent.get(parentKey))[index]),
      indexNumber: null,
      status: "active" as const,
      deletedAt: null,
      ownerId:
        params.scope.spaceType === "PERSONAL"
          ? params.scope.ownerId
          : (params.actorId ?? null),
      createdBy: params.actorId ?? null,
      updatedBy: params.actorId ?? null,
    };
  });
  const inserted: Array<{
    id: string;
    name: string;
    parentId: string | null;
  }> = [];
  for (const valuesChunk of chunkArray(values, CHUNK)) {
    const chunk = await tx.insert(node).values(valuesChunk).returning({
      id: node.id,
      name: node.name,
      parentId: node.parentId,
    });
    inserted.push(...chunk);
  }
  if (params.scope.spaceType === "DATAROOM") {
    await spliceBulkRanks(tx, params.scope, inserted, inserts, values);
  }
  const docInsertByKey = new Map<string, (typeof inserts)[number]>();
  for (const ins of inserts) {
    docInsertByKey.set(
      `${ins.parentId ?? "__root__"}:${nameKeyOf(ins.finalName)}`,
      ins,
    );
  }
  inserted.forEach((row, index) => {
    const mapKey = `${row.parentId ?? "__root__"}:${nameKeyOf(row.name)}`;
    const insert = docInsertByKey.get(mapKey) ?? defined(inserts[index]);
    if (docInsertByKey.has(mapKey)) docInsertByKey.delete(mapKey);
    result.created.push({
      key: insert.item.key,
      id: row.id,
      name: row.name,
      parentId: row.parentId,
      documentId: insert.item.documentId,
    });
  });
  return result;
}
type CopyFolderSource = DepthSortableFolder & {
  name: string;
  nodeType?: string | null | undefined;
};
export type CopyFolderSubtreeOptions = {
  dataRoomId: string;
  organizationId: string;
  ownerId: string;
  sourceFolders: CopyFolderSource[];
  targetParentFolderId: string | null;
};
export type FolderSubtree = {
  sourceIdToTargetId: Map<string, string>;
  createdFolders: Array<{
    id: string;
    name: string;
    parentId: string | null;
  }>;
  folderPermissionSync: Array<{
    roomFolderId: string;
    parentRoomFolderId: string | null;
  }>;
};
export async function copyFolderSubtree(
  client: DbOrTx,
  params: CopyFolderSubtreeOptions,
): Promise<FolderSubtree> {
  const {
    dataRoomId,
    organizationId,
    ownerId,
    sourceFolders,
    targetParentFolderId,
  } = params;
  const inSet = new Set(sourceFolders.map((folder) => folder.id));
  const { ordered, depthById } = sortFoldersByDepth(sourceFolders, inSet);
  const foldersByDepth = groupItemsByDepth(ordered, (folder) =>
    defined(depthById.get(folder.id)),
  );
  const depths = [...foldersByDepth.keys()].toSorted((a, b) => a - b);
  const scope: NodeScope = {
    spaceType: "DATAROOM",
    dataRoomId,
    organizationId,
  };
  const allParents = new Set<string | null>([targetParentFolderId]);
  for (const folder of sourceFolders) {
    if (folder.parentId) allParents.add(folder.parentId);
  }
  await lockNodeParents(client, scope, [...allParents]);
  if (targetParentFolderId) {
    const parent = await client.query.node.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, targetParentFolderId),
            eq(t.dataRoomId, dataRoomId),
            eq(t.spaceType, "DATAROOM"),
            eq(t.nodeType, "FOLDER"),
            eq(t.status, "active"),
          ),
      },
    });
    if (!parent) {
      throw new ApiError({
        code: "not_found",
        message: "Destination folder was not found in the target dataroom",
      });
    }
    // Row-lock the destination across the depth read + copy (same
    // concurrent-move window as bulk folder creation).
    await client
      .select({ id: node.id })
      .from(node)
      .where(eq(node.id, targetParentFolderId))
      .for("update")
      .limit(1);
    // Absolute depth guard: copied roots land at targetDepth+1, so the
    // deepest copied folder must stay within the tree-walk cap.
    const depthResult = await client.execute<{ depth: number }>(
      sql`WITH RECURSIVE up AS (
        SELECT id, "parentId", 0 AS depth FROM node WHERE id = ${targetParentFolderId}
        UNION ALL
        SELECT n.id, n."parentId", up.depth + 1 FROM node n JOIN up ON n.id = up."parentId"
        WHERE up.depth < ${MAX_TREE_DEPTH + 1}
      ) SELECT COALESCE(MAX(depth), 0) AS depth FROM up`,
    );
    const targetDepth = Number(depthResult.rows[0]?.depth ?? 0);
    const maxRelativeDepth = Math.max(0, ...depthById.values());
    if (targetDepth + 1 + maxRelativeDepth > MAX_TREE_DEPTH) {
      throw new ApiError({
        code: "bad_request",
        message: `Maximum folder depth of ${MAX_TREE_DEPTH} exceeded at the destination`,
      });
    }
  }
  const sourceIdToTargetId = new Map<string, string>();
  const createdFolders: Array<{
    id: string;
    name: string;
    parentId: string | null;
  }> = [];
  const folderPermissionSync: Array<{
    roomFolderId: string;
    parentRoomFolderId: string | null;
  }> = [];
  for (const depth of depths) {
    const foldersAtDepth = defined(foldersByDepth.get(depth));
    const bulkItems: BulkFolderNode[] = [];
    const targetParentBySourceId = new Map<string, string | null>();
    for (const sourceFolder of foldersAtDepth) {
      const isStructuralRoot =
        sourceFolder.parentId === null || !inSet.has(sourceFolder.parentId);
      const targetParentId = isStructuralRoot
        ? targetParentFolderId
        : (sourceIdToTargetId.get(defined(sourceFolder.parentId)) ?? null);
      if (!isStructuralRoot && !targetParentId) {
        throw new Error(
          "Cannot copy folder: parent was not created before its child",
        );
      }
      targetParentBySourceId.set(sourceFolder.id, targetParentId);
      bulkItems.push({
        key: sourceFolder.id,
        parentId: targetParentId,
        name: sourceFolder.name,
        nodeType: sourceFolder.nodeType === "SECTION" ? "SECTION" : "FOLDER",
      });
    }
    const { created, failed } = await createFolderNodesBulk(client, {
      scope,
      folders: bulkItems,
      actorId: ownerId,
      status: "active",
    });
    if (failed.length > 0) {
      throw new Error(
        `Failed to copy folders: ${failed.map((f) => f.error).join("; ")}`,
      );
    }
    for (const row of created) {
      const targetParentId = targetParentBySourceId.get(row.key) ?? null;
      sourceIdToTargetId.set(row.key, row.id);
      folderPermissionSync.push({
        roomFolderId: row.id,
        parentRoomFolderId: targetParentId,
      });
      createdFolders.push({
        id: row.id,
        name: row.name,
        parentId: targetParentId,
      });
    }
  }
  // Copied folders keep their tags (same tx as the folder creation).
  const sourceTagRows = await client
    .select({ nodeId: nodeTag.nodeId, tagId: nodeTag.tagId })
    .from(nodeTag)
    .where(inArray(nodeTag.nodeId, [...sourceIdToTargetId.keys()]));
  const copiedTags = sourceTagRows.flatMap((row) => {
    const targetId = sourceIdToTargetId.get(row.nodeId);
    return targetId ? [{ nodeId: targetId, tagId: row.tagId }] : [];
  });
  // A tag deleted mid-copy must skip, not FK-abort the whole copy.
  const foundTagIds = new Set(
    await lockTagsTx(
      client,
      scope.organizationId,
      copiedTags.map((row) => row.tagId),
    ),
  );
  const liveCopiedTags = copiedTags.filter((row) => foundTagIds.has(row.tagId));
  if (liveCopiedTags.length > 0) {
    await client.insert(nodeTag).values(liveCopiedTags).onConflictDoNothing();
  }
  return { sourceIdToTargetId, createdFolders, folderPermissionSync };
}
