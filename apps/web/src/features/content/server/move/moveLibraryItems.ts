import "server-only";

import { generateNKeysBetween } from "fractional-indexing";

import { db, eq, inArray, isNull, sql, type TxClient } from "@hvelv/db";
import { node } from "@hvelv/db/schema";

import {
  lockNodeParents,
  maybeCompact,
  nodeScopeWhere,
  type NodeScope,
} from "@/features/content/server/nodes/ordering";
import { findConflictingNodeIds } from "@/features/content/server/nodes/service/helpers/batchLookups";
import { rowInScope } from "@/features/content/server/nodes/service/helpers/folderParent";
import { existsLibraryPlacement } from "@/features/content/server/nodes/service/helpers/libraryPlacement";
import { nameKeyOf } from "@/features/content/server/nodes/service/helpers/naming/nameKey";
import { NodeNameConflictError } from "@/features/content/server/nodes/service/helpers/naming/nodeNameConflictError";
import { planPlacementRenames } from "@/features/content/server/nodes/service/helpers/planPlacementRenames";
import { assertDepthWithinLimit } from "@/features/content/server/nodes/service/shared";
import { moveFolderCore, type FolderError } from "@/features/folders/server";
import { ApiError } from "@/lib/api/errors";
import { chunkArray } from "@/lib/async/mapWithConcurrency";
import { andAll } from "@/lib/db/sqlPredicates";
import { defined } from "@/lib/defined";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";
import {
  buildObjectDispatchBatch,
  type ObjectDispatchSubject,
} from "@/lib/webhooks/objectDispatch";

import { planMoveNames } from "./libraryMovePlan";

export type Move =
  { success: true; dispatches: Dispatch[] } | { success: false; error: string };

export type MoveLibraryItemsOptions = {
  organizationId: string;
  documentIds: string[];
  folderIds: string[];
  targetFolderId: string | null;
  userId?: string | null | undefined;
  scope?: "ALL" | "SHARED" | undefined;
};

class MoveLibraryItemsAbortError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MoveLibraryItemsAbortError";
  }
}

class MoveFoldersAbortError extends Error {
  readonly folderName: string;
  readonly code: FolderError;

  constructor(folderName: string, code: FolderError) {
    super(`Move folders aborted: ${code}`);
    this.folderName = folderName;
    this.code = code;
    this.name = "MoveFoldersAbortError";
  }
}

function moveFoldersErrorMessage(name: string, code: FolderError): string {
  switch (code) {
    case "not_found":
      return "Some folders were not found or you don't have permission to move them";
    case "parent_not_found":
      return "Target folder not found";
    case "move_into_self":
      return "Cannot move a folder into itself";
    case "move_into_subfolder":
      return "Cannot move a folder into its own subfolder";
    case "too_many_similar":
      return `Too many folders with similar names: ${name}`;
    case "conflict":
    case "reserve_failed":
    case "failed":
    case "invalid_placement":
    case "limit_exceeded":
    default:
      return "Failed to move folders";
  }
}

/** Greatest position among a parent's active siblings. */
async function lastActivePosition(
  tx: TxClient,
  scope: NodeScope,
  parentId: string | null,
): Promise<string | null> {
  const rows = await tx
    .select({ position: node.position })
    .from(node)
    .where(
      andAll(
        nodeScopeWhere(node, scope),
        eq(node.status, "active"),
        parentId === null ? isNull(node.parentId) : eq(node.parentId, parentId),
      ),
    )
    .orderBy(sql`${node.position} collate "C" desc`)
    .limit(1);
  return rows[0]?.position ?? null;
}

/** Fresh trailing keys for a bulk move, in order. A key that outgrew the
 *  length cap compacts the parent once, so the keys are regenerated after. */
async function appendMovePositions(
  tx: TxClient,
  scope: NodeScope,
  parentId: string | null,
  count: number,
): Promise<string[]> {
  if (count === 0) return [];
  const generate = async () =>
    generateNKeysBetween(
      await lastActivePosition(tx, scope, parentId),
      null,
      count,
    );
  let positions = await generate();
  if (await maybeCompact(tx, scope, parentId, positions)) {
    positions = await generate();
  }
  return positions;
}

async function moveDocsToFolderTx(
  tx: TxClient,
  params: MoveLibraryItemsOptions,
): Promise<Move> {
  const { documentIds, targetFolderId, organizationId } = params;

  const documents = await tx.query.document.findMany({
    columns: { id: true, name: true },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.id, documentIds),
          eq(t.organizationId, organizationId),
          eq(t.status, "active"),
          existsLibraryPlacement(t.id, "active", organizationId),
        ),
    },
  });

  if (documents.length !== documentIds.length) {
    return {
      success: false,
      error:
        "Some documents were not found or you don't have permission to move them",
    };
  }

  if (targetFolderId) {
    const targetFolder = await tx.query.node.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, targetFolderId),
            eq(t.organizationId, organizationId),
            eq(t.spaceType, "LIBRARY"),
            eq(t.nodeType, "FOLDER"),
            eq(t.status, "active"),
          ),
      },
    });

    if (!targetFolder) {
      return { success: false, error: "Target folder not found" };
    }
  }

  const { syncPlacementNamesBulk } =
    await import("@/features/content/server/nodes/service");
  const now = new Date();
  // One placement read for the whole batch.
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
          inArray(t.documentId, documentIds),
          eq(t.organizationId, organizationId),
          eq(t.spaceType, "LIBRARY"),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.status, "active"),
        ),
    },
  });
  // A placement vanishing between the entity check and this read is a
  // concurrent change: abort the whole move instead of silently skipping
  // the document while reporting success.
  if (placements.length !== documentIds.length) {
    return {
      success: false,
      error:
        "Some documents were not found or you don't have permission to move them",
    };
  }
  const scope: NodeScope = { spaceType: "LIBRARY", organizationId };
  // Canonical lock order for every touched parent (sources + destination),
  // then one id-ordered row lock over all placements and the destination.
  await lockNodeParents(tx, scope, [
    ...placements.map((placement) => placement.parentId),
    targetFolderId,
  ]);
  const rowLockIds = [
    ...new Set([
      ...placements.map((placement) => placement.id),
      ...(targetFolderId ? [targetFolderId] : []),
    ]),
  ].sort();
  const lockedRows = await tx
    .select({
      id: node.id,
      name: node.name,
      parentId: node.parentId,
      spaceType: node.spaceType,
      organizationId: node.organizationId,
      dataRoomId: node.dataRoomId,
      ownerId: node.ownerId,
      nodeType: node.nodeType,
      status: node.status,
    })
    .from(node)
    .where(inArray(node.id, rowLockIds))
    .orderBy(node.id)
    .for("update");
  const lockedById = new Map(lockedRows.map((row) => [row.id, row]));
  if (targetFolderId) {
    const target = lockedById.get(targetFolderId);
    // Same 404 as requireActiveFolderParent.
    if (
      !target ||
      target.nodeType !== "FOLDER" ||
      target.status !== "active" ||
      !rowInScope(scope, target)
    ) {
      throw new ApiError({
        code: "not_found",
        message: "Parent folder not found or not active",
      });
    }
  }
  for (const placement of placements) {
    const fresh = lockedById.get(placement.id);
    if (!fresh) {
      throw new ApiError({ code: "not_found", message: "Node not found" });
    }
    // Re-read under the row lock: a concurrent trash/move since the snapshot
    // means the locks cover the wrong scope - fail for a clean retry.
    if (
      fresh.status !== "active" ||
      fresh.parentId !== placement.parentId ||
      fresh.spaceType !== placement.spaceType ||
      fresh.organizationId !== placement.organizationId ||
      (fresh.dataRoomId ?? null) !== (placement.dataRoomId ?? null) ||
      fresh.ownerId !== placement.ownerId
    ) {
      throw new ApiError({
        code: "conflict",
        message: "Node changed concurrently; retry the move",
      });
    }
  }
  // Document placements are leaves: the row lock above already covers their
  // subtree, so there is no cycle or subtree-height walk left to run.
  await assertDepthWithinLimit(tx, targetFolderId);

  // Every active sibling name in the target, read under the parent lock:
  // batch placements already living there are residents, not blockers, but
  // their names must still be reserved for the incoming documents.
  const existingInTarget = await tx.query.node.findMany({
    columns: { name: true },
    where: {
      RAW: (t) =>
        andAll(
          targetFolderId ? eq(t.parentId, targetFolderId) : isNull(t.parentId),
          eq(t.organizationId, organizationId),
          eq(t.spaceType, "LIBRARY"),
          eq(t.status, "active"),
        ),
    },
  });
  const residentNamesByDocId = new Map<string, string[]>();
  for (const placement of placements) {
    const fresh = defined(lockedById.get(placement.id));
    if (
      !placement.documentId ||
      (fresh.parentId ?? null) !== (targetFolderId ?? null)
    ) {
      continue;
    }
    const names = residentNamesByDocId.get(placement.documentId) ?? [];
    names.push(fresh.name);
    residentNamesByDocId.set(placement.documentId, names);
  }
  // nameKeyOf (NFC + trim + lowercase), matching the DB uniqueness
  // invariant so a move can't produce a visually-identical sibling.
  const namePlan = planMoveNames(
    documents.map((doc) => ({
      ...doc,
      residentNames: residentNamesByDocId.get(doc.id) ?? [],
    })),
    existingInTarget.map((row) => row.name),
  );
  if (!namePlan.ok) return { success: false, error: namePlan.error };
  const { planned } = namePlan;

  const placementByDoc = new Map(
    placements.map((placement) => [placement.documentId as string, placement]),
  );
  const entries = planned.map((p) => {
    const placement = defined(placementByDoc.get(p.id));
    return {
      placementId: placement.id,
      currentName: defined(lockedById.get(placement.id)).name,
      parentId: targetFolderId,
      finalName: p.finalName,
    };
  });
  const nameKeys = [
    ...new Set(
      entries
        .filter((entry) => entry.currentName !== entry.finalName)
        .map((entry) => nameKeyOf(entry.finalName.trim())),
    ),
  ];
  const parents = [
    ...new Set(
      entries
        .filter((entry) => entry.currentName !== entry.finalName)
        .map((entry) => entry.parentId),
    ),
  ];
  const conflictsByKey = await findConflictingNodeIds(tx, {
    organizationId,
    nameKeys,
    parents,
  });
  let renames;
  try {
    renames = planPlacementRenames({
      entries,
      conflictsByKey,
      organizationId,
    });
  } catch (error) {
    if (error instanceof NodeNameConflictError) {
      throw new MoveLibraryItemsAbortError(error.message);
    }
    throw error;
  }
  const placementsInOrder = planned.map((p) =>
    defined(placementByDoc.get(p.id)),
  );
  // Fresh keys sort after every current sibling (nothing is excluded): batch
  // rows still hold their old keys while the UPDATE runs, so a key reused
  // from a moving row would trip node_lib_position_key mid-statement.
  const positions = await appendMovePositions(
    tx,
    scope,
    targetFolderId,
    placementsInOrder.length,
  );
  const renameById = new Map(
    renames.map((rename) => [rename.placementId, rename]),
  );
  const moves = placementsInOrder.map((placement, index) => {
    const rename = renameById.get(placement.id);
    return {
      id: placement.id,
      position: defined(positions[index]),
      name: rename?.name ?? null,
      nameKey: rename?.nameKey ?? null,
    };
  });
  // Move and rename ride the same row write: flipping the parent first would
  // transiently duplicate a resident's name (node_lib_name_key), which the
  // old per-document path avoided by renaming under the parent lock.
  for (const chunk of chunkArray(moves, 1000)) {
    const values = sql.join(
      chunk.map(
        (row) =>
          sql`(${row.id}::uuid, ${row.position}::text, ${row.name}::text, ${row.nameKey}::text)`,
      ),
      sql`, `,
    );
    const result = await tx.execute<{ id: string }>(sql`
      UPDATE "node" n
      SET "parentId" = ${targetFolderId},
          "position" = v."position",
          "name" = COALESCE(v."name", n."name"),
          "nameKey" = COALESCE(v."nameKey", n."nameKey"),
          "nameOverridden" = CASE WHEN v."name" IS NULL THEN n."nameOverridden" ELSE false END,
          "updatedBy" = CASE WHEN v."name" IS NULL THEN n."updatedBy" ELSE NULL END,
          "updatedAt" = ${now}
      FROM (VALUES ${values}) AS v("id", "position", "name", "nameKey")
      WHERE n."id" = v."id"
      RETURNING n.id
    `);
    if (result.rows.length !== chunk.length) {
      throw new ApiError({ code: "not_found", message: "Node not found" });
    }
  }

  for (const chunk of chunkArray(planned, 1000)) {
    const values = sql.join(
      chunk.map((p) => sql`(${p.id}::uuid, ${p.finalName}::text)`),
      sql`, `,
    );
    await tx.execute(sql`
      UPDATE "document" d
      SET "name" = v."name", "updatedAt" = ${now}
      FROM (VALUES ${values}) AS v("id", "name")
      WHERE d."id" = v."id" AND d."organizationId" = ${organizationId}
    `);
  }
  await syncPlacementNamesBulk(tx, {
    organizationId,
    namesByDocumentId: new Map(planned.map((p) => [p.id, p.finalName])),
  });

  const dispatches: Dispatch[] = [];
  const movedSubjects: ObjectDispatchSubject[] = planned.map((p) => ({
    kind: "document",
    id: p.id,
    name: p.finalName,
  }));
  dispatches.push(
    ...(await buildObjectDispatchBatch({
      tx,
      organizationId,
      object: "document",
      action: "updated",
      subjects: movedSubjects,
      userId: params.userId,
      updatedFields: ["folderId"],
    })),
  );

  return { success: true, dispatches };
}

async function moveFoldersToFolderTx(
  tx: TxClient,
  params: MoveLibraryItemsOptions,
): Promise<Move> {
  const { folderIds, targetFolderId, organizationId } = params;

  const folders = await tx.query.node.findMany({
    columns: { id: true, name: true },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.id, folderIds),
          eq(t.organizationId, organizationId),
          eq(t.spaceType, "LIBRARY"),
          eq(t.nodeType, "FOLDER"),
          eq(t.status, "active"),
        ),
    },
  });

  if (folders.length !== folderIds.length) {
    return {
      success: false,
      error:
        "Some folders were not found or you don't have permission to move them",
    };
  }

  const { filterTopmostIds } =
    await import("@/features/content/server/nodes/service/helpers/queries");
  const topmostIds = await filterTopmostIds(
    tx,
    { space: "LIBRARY", organizationId },
    folderIds,
  );
  const rootIds = new Set(topmostIds);
  const roots = folders.filter((folder) => rootIds.has(folder.id));

  const dispatches: Dispatch[] = [];
  const folderSubjectsByFields = new Map<
    string,
    { fields: string[]; subjects: ObjectDispatchSubject[] }
  >();
  for (const folderRow of roots) {
    const result = await moveFolderCore(tx, {
      organizationId,
      folderId: folderRow.id,
      newParentId: targetFolderId,
      newName: folderRow.name,
      dedupe: "auto-rename",
      userId: params.userId,
    });

    if (!result.ok) {
      throw new MoveFoldersAbortError(folderRow.name, result.error);
    }
    if (result.data.folderSubject) {
      const key = result.data.updatedFields.join(",");
      const group = folderSubjectsByFields.get(key) ?? {
        fields: result.data.updatedFields,
        subjects: [],
      };
      group.subjects.push(result.data.folderSubject);
      folderSubjectsByFields.set(key, group);
    }
  }
  for (const group of folderSubjectsByFields.values()) {
    dispatches.push(
      ...(await buildObjectDispatchBatch({
        tx,
        organizationId,
        object: "folder",
        action: "updated",
        subjects: group.subjects,
        userId: params.userId,
        updatedFields: group.fields,
      })),
    );
  }

  return { success: true, dispatches };
}

/** Moves documents and folders into one library target, in a single transaction. */
export async function moveLibraryItems(
  params: MoveLibraryItemsOptions,
): Promise<Move> {
  const normalized: MoveLibraryItemsOptions = {
    ...params,
    documentIds: [...new Set(params.documentIds)],
    folderIds: [...new Set(params.folderIds)],
  };
  try {
    return await db.transaction(async (tx): Promise<Move> => {
      const dispatches: Dispatch[] = [];
      if (normalized.documentIds.length > 0) {
        const docResult = await moveDocsToFolderTx(tx, normalized);
        if (!docResult.success) {
          throw new MoveLibraryItemsAbortError(docResult.error);
        }
        dispatches.push(...docResult.dispatches);
      }
      if (normalized.folderIds.length > 0) {
        const folderResult = await moveFoldersToFolderTx(tx, normalized);
        if (!folderResult.success) {
          throw new MoveLibraryItemsAbortError(folderResult.error);
        }
        dispatches.push(...folderResult.dispatches);
      }
      return { success: true, dispatches };
    });
  } catch (error) {
    if (error instanceof MoveFoldersAbortError) {
      return {
        success: false,
        error: moveFoldersErrorMessage(error.folderName, error.code),
      };
    }
    if (error instanceof MoveLibraryItemsAbortError) {
      return { success: false, error: error.message };
    }
    throw error;
  }
}
