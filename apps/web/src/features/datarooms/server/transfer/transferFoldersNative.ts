import "server-only";

import { db, eq, inArray, sql, type DbOrTx } from "@hvelv/db";

import {
  copyFolderSubtree as copyRoomSubtree,
  MAX_TREE_DEPTH,
  trashNode,
} from "@/features/content/server";
import { loadLinkPermissionDocs } from "@/features/datarooms/server/access/linkPermissionDocs";
import { trashOrphanRoomDocs } from "@/features/datarooms/server/access/roomOnlyDocs";
import { lockWritableRoomTx } from "@/features/datarooms/server/rooms/roomLocks";
import { upsertDocsInFolderTx } from "@/features/datarooms/server/transfer/transferDocuments";
import { SAME_ROOM_ERROR } from "@/features/datarooms/server/transfer/transferGuards";
import { syncNewContentLinkPerms } from "@/features/sharing/server";
import { ApiError, publicErrorMessage } from "@/lib/api/errors";
import { andAll } from "@/lib/db/sqlPredicates";
import { sqlTextList } from "@/lib/utils/sql";

type TransferMode = "copy" | "move";

interface TransferFoldersOptions {
  organizationId: string;
  sourceDataRoomId: string;
  targetDataRoomId: string;
  sourceRootFolderIds: string[];
  targetParentFolderId: string | null;
  ownerId: string;
  actorUserId: string;
  mode: TransferMode;
  includeDocuments?: boolean | undefined;
}

type TransferFolders =
  | {
      ok: true;
      foldersAdded: number;
      documentsAdded: number;
      rootFolders: Array<{ id: string; name: string }>;
      transferredFolders: Array<{ id: string; name: string }>;
      transferredDocuments: Array<{ id: string; name: string }>;
      folderIdMap: Record<string, string>;
      promptDocs: Array<{
        id: string;
        name: string;
        contentType: string | null;
      }>;
    }
  | { ok: false; error: string };

/** Copy/move subtrees in one tx; move also trashes the source. */
export async function transferFoldersDb(
  params: TransferFoldersOptions,
  client: DbOrTx = db,
): Promise<TransferFolders> {
  const {
    organizationId,
    sourceDataRoomId,
    targetDataRoomId,
    targetParentFolderId,
    ownerId,
    actorUserId,
    mode,
  } = params;
  const includeDocuments = params.includeDocuments !== false;

  const uniqueRootIds = [...new Set(params.sourceRootFolderIds)];
  if (uniqueRootIds.length === 0) {
    return { ok: false, error: "At least one folder is required" };
  }

  if (sourceDataRoomId === targetDataRoomId) {
    return { ok: false, error: SAME_ROOM_ERROR };
  }

  const rootRows = await client.query.node.findMany({
    columns: { id: true, name: true },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.id, uniqueRootIds),
          eq(t.dataRoomId, sourceDataRoomId),
          eq(t.spaceType, "DATAROOM"),
          eq(t.nodeType, "FOLDER"),
          eq(t.status, "active"),
        ),
    },
  });

  if (rootRows.length !== uniqueRootIds.length) {
    return {
      ok: false,
      error: "Some folders were not found in the source dataroom",
    };
  }

  if (targetParentFolderId) {
    const parentOk = await client.query.node.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, targetParentFolderId),
            eq(t.dataRoomId, targetDataRoomId),
            eq(t.spaceType, "DATAROOM"),
            eq(t.nodeType, "FOLDER"),
            eq(t.status, "active"),
          ),
      },
    });
    if (!parentOk) {
      return {
        ok: false,
        error: "Destination folder was not found in the target dataroom",
      };
    }
  }

  // All descendant folder ids via recursive CTE (no closure table).
  const { rows: subtree } = await client.execute<{ id: string }>(
    sql`WITH RECURSIVE down AS (
      SELECT id, 0 AS depth FROM node WHERE id IN (${sqlTextList(uniqueRootIds)})
        AND "dataRoomId" = ${sourceDataRoomId} AND "spaceType" = 'DATAROOM'
      UNION ALL
      SELECT n.id, d.depth + 1 FROM node n JOIN down d ON n."parentId" = d.id
      WHERE n."dataRoomId" = ${sourceDataRoomId} AND n."spaceType" = 'DATAROOM'
        AND d.depth < ${MAX_TREE_DEPTH}
    ) SELECT id FROM down`,
  );
  const allSourceFolderIds = new Set(subtree.map((r) => r.id));

  const sourceFolders = await client.query.node.findMany({
    columns: {
      id: true,
      name: true,
      parentId: true,
      position: true,
      nodeType: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.id, [...allSourceFolderIds]),
          eq(t.dataRoomId, sourceDataRoomId),
          eq(t.spaceType, "DATAROOM"),
          inArray(t.nodeType, ["FOLDER", "SECTION"]),
          eq(t.status, "active"),
        ),
    },
  });

  const activeSourceIds = new Set(sourceFolders.map((f) => f.id));
  if (!uniqueRootIds.every((id) => activeSourceIds.has(id))) {
    return {
      ok: false,
      error: "Some folders in the selection are no longer available",
    };
  }
  const activeFolderIdList = [...activeSourceIds];

  const sourceDocumentRows = includeDocuments
    ? await client.query.node.findMany({
        columns: { documentId: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.dataRoomId, sourceDataRoomId),
              eq(t.spaceType, "DATAROOM"),
              eq(t.nodeType, "DOCUMENT"),
              eq(t.status, "active"),
              inArray(t.parentId, activeFolderIdList),
            ),
        },
        with: {
          document: {
            columns: { id: true, name: true },
          },
        },
      })
    : [];

  const transferredDocuments: Array<{ id: string; name: string }> = [];
  const transferredDocumentIds = new Set<string>();
  for (const row of sourceDocumentRows) {
    const docId = row.documentId ?? "";
    if (!docId || transferredDocumentIds.has(docId)) continue;
    transferredDocumentIds.add(docId);
    transferredDocuments.push({
      id: docId,
      name: row.document?.name ?? "",
    });
  }

  const transferredFolders = sourceFolders.map((folder) => ({
    id: folder.id,
    name: folder.name,
  }));

  type TransferStats = {
    foldersAdded: number;
    documentsAdded: number;
    folderIdMap: Record<string, string>;
    permissionSync: Map<string, string>;
    folderPermissionSync: Array<{
      roomFolderId: string;
      parentRoomFolderId: string | null;
    }>;
  };

  try {
    const stats = await client.transaction(
      async (tx): Promise<TransferStats> => {
        for (const roomId of [
          ...new Set([targetDataRoomId, sourceDataRoomId]),
        ].sort()) {
          await lockWritableRoomTx(tx, roomId, organizationId);
        }
        const liveFolders = await tx.query.node.findMany({
          columns: { id: true },
          where: {
            RAW: (t) =>
              andAll(
                inArray(t.id, activeFolderIdList),
                eq(t.dataRoomId, sourceDataRoomId),
                eq(t.spaceType, "DATAROOM"),
                inArray(t.nodeType, ["FOLDER", "SECTION"]),
                eq(t.status, "active"),
              ),
          },
        });
        if (liveFolders.length !== activeFolderIdList.length) {
          throw new Error(
            "Some folders in the selection are no longer available",
          );
        }
        const copy = await copyRoomSubtree(tx, {
          dataRoomId: targetDataRoomId,
          organizationId,
          ownerId,
          sourceFolders,
          targetParentFolderId,
        });

        const foldersAdded = copy.createdFolders.length;
        let documentsAdded = 0;
        const permissionSync = new Map<string, string>();
        const folderPermissionSync = copy.folderPermissionSync;

        const junctions = includeDocuments
          ? await tx.query.node.findMany({
              columns: { documentId: true, parentId: true },
              where: {
                RAW: (t) =>
                  andAll(
                    eq(t.dataRoomId, sourceDataRoomId),
                    eq(t.spaceType, "DATAROOM"),
                    eq(t.nodeType, "DOCUMENT"),
                    eq(t.status, "active"),
                    inArray(t.parentId, [...allSourceFolderIds]),
                  ),
              },
            })
          : [];

        const byTargetFolder = new Map<string, string[]>();
        for (const junction of junctions) {
          if (!junction.parentId || !junction.documentId) {
            continue;
          }
          const targetFolderId = copy.sourceIdToTargetId.get(junction.parentId);
          if (!targetFolderId) {
            continue;
          }
          const list = byTargetFolder.get(targetFolderId) ?? [];
          list.push(junction.documentId);
          byTargetFolder.set(targetFolderId, list);
        }

        for (const [targetFolderId, docIds] of byTargetFolder) {
          const uniqueDocIds = [...new Set(docIds)];
          const up = await upsertDocsInFolderTx(tx, {
            organizationId,
            dataRoomId: targetDataRoomId,
            documentIds: uniqueDocIds,
            targetFolderId,
            tagSourceRoomId: sourceDataRoomId,
          });
          if (!up.ok) {
            throw new ApiError({ code: "bad_request", message: up.error });
          }
          documentsAdded += up.addedCount;
          for (const id of up.processedDocumentIds) {
            permissionSync.set(id, targetFolderId);
          }
        }

        if (mode === "move") {
          for (const rootId of uniqueRootIds) {
            await trashNode(tx, { nodeId: rootId, actorId: actorUserId });
          }

          const movedDocIds = [...permissionSync.keys()];
          if (movedDocIds.length > 0) {
            await trashOrphanRoomDocs(organizationId, movedDocIds, tx);
          }
        }

        const folderIdMap: Record<string, string> = {};
        for (const [sourceId, targetId] of copy.sourceIdToTargetId) {
          folderIdMap[sourceId] = targetId;
        }

        // Same transaction as the placements: see syncNewContentLinkPerms.
        await syncNewContentLinkPerms({
          client: tx,
          dataRoomId: targetDataRoomId,
          folders: folderPermissionSync,
          documents: [...permissionSync].map(([documentId, roomFolderId]) => ({
            documentId,
            roomFolderId,
          })),
        });

        return {
          foldersAdded,
          documentsAdded,
          folderIdMap,
          permissionSync,
          folderPermissionSync,
        };
      },
    );

    const promptDocs = includeDocuments
      ? await loadLinkPermissionDocs(organizationId, targetDataRoomId, [
          ...stats.permissionSync.keys(),
        ])
      : [];

    return {
      ok: true,
      foldersAdded: stats.foldersAdded,
      documentsAdded: stats.documentsAdded,
      rootFolders: rootRows,
      transferredFolders,
      transferredDocuments,
      folderIdMap: stats.folderIdMap,
      promptDocs,
    };
  } catch (e) {
    return {
      ok: false,
      error: publicErrorMessage(
        e,
        "Failed to transfer folders between datarooms",
        "room:transfer-folders",
      ),
    };
  }
}
