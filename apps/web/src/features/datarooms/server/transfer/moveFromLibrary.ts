import "server-only";

import { db, eq, inArray, sql, type TxClient } from "@hvelv/db";

import { MAX_TREE_DEPTH } from "@/features/content/server";
import { trashFolderTreeCore } from "@/features/folders/server";
import { andAll } from "@/lib/db/sqlPredicates";
import { sqlTextList } from "@/lib/utils/sql";

export type MoveFromLibrary = { ok: true } | { ok: false; error: string };

async function filterRootOrgFolderIdsTx(
  tx: TxClient,
  folderIds: string[],
): Promise<string[]> {
  const unique = [...new Set(folderIds)];
  if (unique.length <= 1) {
    return unique;
  }

  // Nested selections ride along; LIBRARY-scoped.
  const { rows: ancestors } = await tx.execute<{ id: string }>(
    sql`WITH RECURSIVE up AS (
      SELECT id, "parentId", id AS "rootId", 0 AS depth FROM node WHERE id IN (${sqlTextList(unique)})
        AND "spaceType" = 'LIBRARY'
      UNION ALL
      SELECT n.id, n."parentId", up."rootId", up.depth + 1
      FROM node n JOIN up ON n.id = up."parentId"
      WHERE n."spaceType" = 'LIBRARY' AND up.depth < ${MAX_TREE_DEPTH}
    ) SELECT DISTINCT "rootId" AS id FROM up WHERE depth > 0 AND id IN (${sqlTextList(unique)})`,
  );
  const nestedSelections = new Set<string>(
    ancestors.map((ancestor) => ancestor.id),
  );

  return unique.filter((id) => !nestedSelections.has(id));
}

export async function hideDocsFromLibraryTx(
  tx: TxClient,
  organizationId: string,
  documentIds: string[],
): Promise<MoveFromLibrary> {
  const uniqueDocumentIds = [...new Set(documentIds)];
  if (uniqueDocumentIds.length === 0) {
    return { ok: true };
  }

  const docs = await tx.query.document.findMany({
    columns: { id: true },
    where: {
      id: { in: uniqueDocumentIds },
      organizationId,
      status: "active",
    },
    with: {
      nodes: {
        columns: { id: true },
        where: {
          spaceType: "DATAROOM",
          status: "active",
        },
        limit: 1,
      },
    },
  });

  if (docs.length !== uniqueDocumentIds.length) {
    return {
      ok: false,
      error: "Some documents were not found or you don't have access",
    };
  }

  const missingRoom = docs.filter((doc) => doc.nodes.length === 0);
  if (missingRoom.length > 0) {
    return {
      ok: false,
      error:
        "Cannot hide from All Documents: each document must belong to at least one data room",
    };
  }

  const { permanentDeleteNode } = await import("@/features/content/server");
  const placements = await tx.query.node.findMany({
    columns: { id: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.organizationId, organizationId),
          eq(t.spaceType, "LIBRARY"),
          eq(t.nodeType, "DOCUMENT"),
          inArray(t.documentId, uniqueDocumentIds),
        ),
    },
  });
  for (const placement of placements) {
    await permanentDeleteNode(tx, { nodeId: placement.id });
  }

  return { ok: true };
}

export async function trashOrgFoldersByIdsTx(
  tx: TxClient,
  organizationId: string,
  folderIds: string[],
  actorId?: string | undefined,
): Promise<MoveFromLibrary> {
  const unique = [...new Set(folderIds)];
  if (unique.length === 0) {
    return { ok: true };
  }

  const folders = await tx.query.node.findMany({
    columns: {
      id: true,
      name: true,
      parentId: true,
      originalParentId: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.id, unique),
          eq(t.organizationId, organizationId),
          eq(t.spaceType, "LIBRARY"),
          eq(t.nodeType, "FOLDER"),
        ),
      status: "active",
    },
  });

  if (folders.length !== unique.length) {
    return {
      ok: false,
      error:
        "Some folders were not found or you don't have permission to move them",
    };
  }

  for (const folder of folders) {
    await trashFolderTreeCore(tx, {
      organizationId,
      folder: { ...folder, actorId },
    });
  }

  return { ok: true };
}

export async function finalizeFolderMoveTx(
  tx: TxClient,
  organizationId: string,
  sourceDocumentIds: string[],
  folderIds: string[],
  actorId?: string | undefined,
): Promise<MoveFromLibrary> {
  const rootFolderIds = await filterRootOrgFolderIdsTx(tx, folderIds);
  if (sourceDocumentIds.length > 0) {
    const hideResult = await hideDocsFromLibraryTx(
      tx,
      organizationId,
      sourceDocumentIds,
    );
    if (!hideResult.ok) return hideResult;
  }
  return trashOrgFoldersByIdsTx(tx, organizationId, rootFolderIds, actorId);
}

export async function assertDocsActiveInRoom(
  dataRoomId: string,
  documentIds: string[],
): Promise<MoveFromLibrary> {
  const unique = [...new Set(documentIds)];
  if (unique.length === 0) {
    return { ok: true };
  }

  const junctions = await db.query.node.findMany({
    columns: { documentId: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.dataRoomId, dataRoomId),
          eq(t.spaceType, "DATAROOM"),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.status, "active"),
          inArray(t.documentId, unique),
        ),
    },
  });

  const found = new Set(junctions.map((j) => j.documentId));
  if (found.size !== unique.length) {
    return {
      ok: false,
      error:
        "Some documents are not in the selected dataroom and could not be moved",
    };
  }

  return { ok: true };
}
