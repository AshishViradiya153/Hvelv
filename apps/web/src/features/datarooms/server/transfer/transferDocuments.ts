import { defined } from "@/lib/defined";

import "server-only";

import { db, eq, inArray, type TxClient } from "@hvelv/db";
import { nodeTag } from "@hvelv/db/schema";

import { assertDocumentUploadCap } from "@/features/billing/server";
import {
  createNode,
  moveNode,
  resolveRestoreNames,
  restoreNode,
  trashNode,
} from "@/features/content/server";
import { trashOrphanRoomDocs } from "@/features/datarooms/server/access/roomOnlyDocs";
import { lockWritableRoomTx } from "@/features/datarooms/server/rooms/roomLocks";
import { SAME_ROOM_ERROR } from "@/features/datarooms/server/transfer/transferGuards";
import { lockTagsTx } from "@/features/tags/server";
import { ApiError, publicErrorMessage } from "@/lib/api/errors";
import { andAll } from "@/lib/db/sqlPredicates";

type TransferMode = "copy" | "move";
interface TransferDocsOptions {
  organizationId: string;
  sourceDataRoomId: string;
  targetDataRoomId: string;
  documentIds: string[];
  targetFolderId: string | null;
  mode: TransferMode;
}
type TransferDocs =
  | {
      ok: true;
      addedToTarget: number;
      removedFromSource: number;
      promptDocIds: string[];
      removedDocumentIds: string[];
    }
  | {
      ok: false;
      error: string;
    };
export async function upsertDocsInFolderTx(
  tx: TxClient,
  input: {
    organizationId: string;
    dataRoomId: string;
    documentIds: string[];
    targetFolderId: string | null;
    moveActive?: boolean | undefined;
    allowTrashedDocument?: boolean | undefined;
    restoreTrashedPlacements?: boolean | undefined;
    uniqueNames?: boolean | undefined;
    /** Room->room copies carry placement tags from the source room. */
    tagSourceRoomId?: string | undefined;
    allowPersonalOwnerId?: string | undefined;
  },
): Promise<
  | {
      ok: true;
      addedCount: number;
      processedDocumentIds: string[];
      createdDocumentIds: string[];
      restoredDocumentIds: string[];
    }
  | {
      ok: false;
      error: string;
    }
> {
  const {
    organizationId,
    dataRoomId,
    targetFolderId,
    documentIds,
    moveActive = false,
    allowTrashedDocument = false,
    restoreTrashedPlacements = true,
    uniqueNames = false,
  } = input;
  const personalPlacements = await tx.query.node.findMany({
    columns: { ownerId: true },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.documentId, documentIds),
          eq(t.organizationId, organizationId),
          eq(t.spaceType, "PERSONAL"),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.status, "active"),
        ),
    },
  });
  const personalPlacement =
    personalPlacements.find((p) => p.ownerId !== input.allowPersonalOwnerId) ??
    null;
  if (personalPlacement) {
    return {
      ok: false,
      error: "Personal documents cannot be linked to a dataroom",
    };
  }

  const documents = await tx.query.document.findMany({
    columns: { id: true, name: true },
    where: {
      id: { in: documentIds },
      organizationId,
      ...(allowTrashedDocument ? {} : { status: "active" as const }),
    },
  });
  if (documents.length !== documentIds.length) {
    return {
      ok: false,
      error:
        "Some documents were not found or you don't have permission to add them",
    };
  }
  const existingNodes = await tx.query.node.findMany({
    columns: { id: true, documentId: true, status: true, parentId: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.dataRoomId, dataRoomId),
          eq(t.spaceType, "DATAROOM"),
          eq(t.nodeType, "DOCUMENT"),
          inArray(t.documentId, documentIds),
        ),
    },
  });
  const activeByDocumentId = new Map<string, (typeof existingNodes)[number]>();
  const trashedByDocumentId = new Map<string, (typeof existingNodes)[number]>();
  for (const n of existingNodes) {
    if (!n.documentId) continue;
    if (n.status === "active") {
      if (!activeByDocumentId.has(n.documentId))
        activeByDocumentId.set(n.documentId, n);
    } else {
      if (!trashedByDocumentId.has(n.documentId))
        trashedByDocumentId.set(n.documentId, n);
    }
  }
  const scope = { spaceType: "DATAROOM" as const, dataRoomId, organizationId };
  const processedDocumentIds: string[] = [];
  const createdDocumentIds: string[] = [];
  const restoredDocumentIds: string[] = [];
  let addedCount = 0;
  const trashedDocs = restoreTrashedPlacements
    ? documents.filter((doc) => trashedByDocumentId.has(doc.id))
    : [];
  const documentsToCreate = documents.filter(
    (doc) =>
      !activeByDocumentId.has(doc.id) &&
      (!restoreTrashedPlacements || !trashedByDocumentId.has(doc.id)),
  );

  // Charge the plan before the placements change: a dataroom placement is metered against the room
  // pool on business+ plans, and every path that adds documents to a room funnels through here.
  await assertDocumentUploadCap(
    tx,
    organizationId,
    { dataRoomId, libraryVisible: false },
    trashedDocs.length + documentsToCreate.length,
  );

  // Rename collisions before reactivating: a same-named active sibling at
  // the original parent would abort restoreNode's bulk activation.
  if (trashedDocs.length > 0) {
    await resolveRestoreNames(
      tx,
      scope,
      trashedDocs.map((doc) => defined(trashedByDocumentId.get(doc.id)).id),
    );
  }
  for (const doc of trashedDocs) {
    const n = defined(trashedByDocumentId.get(doc.id));
    await restoreNode(tx, { nodeId: n.id });
    await moveNode(tx, { nodeId: n.id, parentId: targetFolderId });
    addedCount += 1;
    restoredDocumentIds.push(doc.id);
    processedDocumentIds.push(doc.id);
  }
  for (const doc of documentsToCreate) {
    const name = doc.name;
    await createNode(tx, {
      scope,
      nodeType: "DOCUMENT",
      documentId: doc.id,
      parentId: targetFolderId,
      name,
      nameMode: uniqueNames ? "auto" : "reject",
    });
    addedCount += 1;
    createdDocumentIds.push(doc.id);
    processedDocumentIds.push(doc.id);
  }
  if (moveActive) {
    for (const doc of documents) {
      const active = activeByDocumentId.get(doc.id);
      if (active && active.parentId !== targetFolderId) {
        await moveNode(tx, { nodeId: active.id, parentId: targetFolderId });
        addedCount += 1;
        processedDocumentIds.push(doc.id);
      }
    }
  }
  const tagSourceRoomId = input.tagSourceRoomId;
  // Already-active target placements also merge source tags on copy.
  const tagCopyDocumentIds = [
    ...new Set([...processedDocumentIds, ...activeByDocumentId.keys()]),
  ];
  if (tagSourceRoomId && tagCopyDocumentIds.length > 0) {
    const processed = tagCopyDocumentIds;
    const sourcePlacements = await tx.query.node.findMany({
      columns: { id: true, documentId: true },
      where: {
        RAW: (t) =>
          andAll(
            inArray(t.documentId, processed),
            eq(t.organizationId, organizationId),
            eq(t.dataRoomId, tagSourceRoomId),
            eq(t.spaceType, "DATAROOM"),
            eq(t.nodeType, "DOCUMENT"),
            eq(t.status, "active"),
          ),
      },
    });
    const targetPlacements = await tx.query.node.findMany({
      columns: { id: true, documentId: true },
      where: {
        RAW: (t) =>
          andAll(
            inArray(t.documentId, processed),
            eq(t.organizationId, organizationId),
            eq(t.dataRoomId, dataRoomId),
            eq(t.spaceType, "DATAROOM"),
            eq(t.nodeType, "DOCUMENT"),
            eq(t.status, "active"),
          ),
      },
    });
    const targetByDoc = new Map<string, string>();
    for (const placement of targetPlacements) {
      if (placement.documentId && !targetByDoc.has(placement.documentId)) {
        targetByDoc.set(placement.documentId, placement.id);
      }
    }
    const sourceIdsByDoc = new Map<string, string[]>();
    for (const placement of sourcePlacements) {
      if (!placement.documentId) continue;
      const list = sourceIdsByDoc.get(placement.documentId) ?? [];
      list.push(placement.id);
      sourceIdsByDoc.set(placement.documentId, list);
    }
    const sourceTagRows =
      sourcePlacements.length > 0
        ? await tx.query.nodeTag.findMany({
            columns: { nodeId: true, tagId: true },
            where: { nodeId: { in: sourcePlacements.map((p) => p.id) } },
          })
        : [];
    const tagsBySourceNode = new Map<string, string[]>();
    for (const row of sourceTagRows) {
      const list = tagsBySourceNode.get(row.nodeId) ?? [];
      list.push(row.tagId);
      tagsBySourceNode.set(row.nodeId, list);
    }
    const targetIds = [...targetByDoc.values()];
    const existingTagRows =
      targetIds.length > 0
        ? await tx.query.nodeTag.findMany({
            columns: { nodeId: true, tagId: true },
            where: { nodeId: { in: targetIds } },
          })
        : [];
    const existingPairs = new Set(
      existingTagRows.map((row) => `${row.nodeId}:${row.tagId}`),
    );
    const toInsert: Array<{ nodeId: string; tagId: string }> = [];
    for (const [documentId, targetNodeId] of targetByDoc) {
      for (const sourceNodeId of sourceIdsByDoc.get(documentId) ?? []) {
        for (const tagId of tagsBySourceNode.get(sourceNodeId) ?? []) {
          if (!existingPairs.has(`${targetNodeId}:${tagId}`)) {
            toInsert.push({ nodeId: targetNodeId, tagId });
          }
        }
      }
    }
    if (toInsert.length > 0) {
      // Lock copied tags like linkDuplicate: a concurrent delete must skip
      // missing tags instead of FK-failing the whole transfer.
      const found = new Set(
        await lockTagsTx(
          tx,
          organizationId,
          toInsert.map((row) => row.tagId),
        ),
      );
      const valid = toInsert.filter((row) => found.has(row.tagId));
      if (valid.length > 0) {
        await tx.insert(nodeTag).values(valid).onConflictDoNothing();
      }
    }
  }

  return {
    ok: true,
    addedCount,
    processedDocumentIds: [...new Set(processedDocumentIds)],
    createdDocumentIds,
    restoredDocumentIds,
  };
}
async function trashSourceDocsTx(
  tx: TxClient,
  input: {
    dataRoomId: string;
    documentIds: string[];
  },
): Promise<
  | {
      ok: true;
      count: number;
    }
  | {
      ok: false;
      error: string;
    }
> {
  const { dataRoomId, documentIds } = input;
  const rows = await tx.query.node.findMany({
    columns: { id: true, documentId: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.dataRoomId, dataRoomId),
          eq(t.spaceType, "DATAROOM"),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.status, "active"),
          inArray(t.documentId, documentIds),
        ),
    },
  });
  // One document may have several placements; compare distinct documents.
  if (new Set(rows.map((r) => r.documentId)).size !== documentIds.length) {
    return {
      ok: false,
      error: "Some documents were not found in the source dataroom",
    };
  }
  for (const r of rows) {
    await trashNode(tx, { nodeId: r.id });
  }
  return { ok: true, count: rows.length };
}
/** Atomically copies or moves document placements to another dataroom. */
export async function transferDocsDb(
  params: TransferDocsOptions,
): Promise<TransferDocs> {
  const {
    organizationId,
    sourceDataRoomId,
    targetDataRoomId,
    documentIds,
    targetFolderId,
    mode,
  } = params;
  const uniqueIds = [...new Set(documentIds)];
  if (uniqueIds.length === 0) {
    return { ok: false, error: "At least one document is required" };
  }
  if (sourceDataRoomId === targetDataRoomId) {
    return { ok: false, error: SAME_ROOM_ERROR };
  }
  const sourceActive = await db.query.node.findMany({
    columns: { documentId: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.dataRoomId, sourceDataRoomId),
          eq(t.spaceType, "DATAROOM"),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.status, "active"),
          inArray(t.documentId, uniqueIds),
        ),
    },
  });
  const foundSource = new Set(sourceActive.map((r) => r.documentId));
  if (foundSource.size !== uniqueIds.length) {
    return {
      ok: false,
      error: "Some documents were not found in this dataroom",
    };
  }
  try {
    return await db.transaction(async (tx) => {
      for (const roomId of [
        ...new Set([targetDataRoomId, sourceDataRoomId]),
      ].sort()) {
        await lockWritableRoomTx(tx, roomId, organizationId);
      }
      // Re-verify sources under lock: a trash between snapshot and tx must
      // not resurrect placements into the target (copy mode).
      const reverified = await tx.query.node.findMany({
        columns: { documentId: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.dataRoomId, sourceDataRoomId),
              eq(t.spaceType, "DATAROOM"),
              eq(t.nodeType, "DOCUMENT"),
              eq(t.status, "active"),
              inArray(t.documentId, uniqueIds),
            ),
        },
      });
      if (
        new Set(reverified.map((r) => r.documentId)).size !== uniqueIds.length
      ) {
        return {
          ok: false,
          error: "Some documents were not found in this dataroom",
        };
      }
      const upsert = await upsertDocsInFolderTx(tx, {
        organizationId,
        dataRoomId: targetDataRoomId,
        documentIds: uniqueIds,
        targetFolderId,
        tagSourceRoomId: sourceDataRoomId,
      });
      if (!upsert.ok) {
        return { ok: false, error: upsert.error };
      }
      let removedFromSource = 0;
      if (mode === "move") {
        const trashed = await trashSourceDocsTx(tx, {
          dataRoomId: sourceDataRoomId,
          documentIds: uniqueIds,
        });
        if (!trashed.ok) {
          throw new ApiError({ code: "bad_request", message: trashed.error });
        }
        removedFromSource = trashed.count;
        await trashOrphanRoomDocs(organizationId, uniqueIds, tx);
      }
      if (mode === "copy" && upsert.addedCount === 0) {
        // Source tags already merged above (in this tx): success with
        // zero placements added, never an error after commit.
        return {
          ok: true,
          addedToTarget: 0,
          removedFromSource: 0,
          promptDocIds: upsert.processedDocumentIds,
          removedDocumentIds: [],
        };
      }
      // Same transaction as the placements: see syncNewContentLinkPerms.
      const { syncNewContentLinkPerms } =
        await import("@/features/sharing/server");
      await syncNewContentLinkPerms({
        client: tx,
        dataRoomId: targetDataRoomId,
        documents: upsert.processedDocumentIds.map((documentId) => ({
          documentId,
          roomFolderId: targetFolderId,
        })),
      });
      return {
        ok: true,
        addedToTarget: upsert.addedCount,
        removedFromSource,
        promptDocIds: upsert.processedDocumentIds,
        // Move trashes every verified source placement above: those
        // removals are auditable even when nothing was newly added.
        removedDocumentIds: mode === "move" ? uniqueIds : [],
      };
    });
  } catch (e) {
    return {
      ok: false,
      error: publicErrorMessage(
        e,
        "Failed to transfer documents",
        "room:transfer-docs",
      ),
    };
  }
}
