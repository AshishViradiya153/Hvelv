import "server-only";

import { db, eq, inArray, notExists, sql, type DbOrTx } from "@hvelv/db";
import { dataRoomExcludedMember, node } from "@hvelv/db/schema";

import {
  copyFolderSubtree as copyRoomSubtree,
  libraryPlacedDocIds,
  MAX_TREE_DEPTH,
} from "@/features/content/server";
import { loadLinkPermissionDocs } from "@/features/datarooms/server/access/linkPermissionDocs";
import { lockWritableRoomTx } from "@/features/datarooms/server/rooms/roomLocks";
import { upsertDocsInFolderTx } from "@/features/datarooms/server/transfer/transferDocuments";
import { isDocumentVisibleToActor } from "@/features/datarooms/shared/documentVisibility";
import { syncNewContentLinkPerms } from "@/features/sharing/server";
import {
  ownerPlacedDocumentIds,
  personalOnlyDocumentIds,
} from "@/lib/api/documentOwnership";
import { andAll } from "@/lib/db/sqlPredicates";
import { defined } from "@/lib/defined";
import { sqlTextList } from "@/lib/utils/sql";

interface FolderAddition {
  organizationId: string;
  dataRoomId: string;
  folderIds: string[];
  ownerId: string;
  targetFolderId?: string | null | undefined;
  documentIds?: string[] | undefined;
  sourceSpace?: "library" | "personal" | undefined;
  client?: DbOrTx | undefined;
  /** Actor visibility scope for staged-document accessibility checks.
   * Required: omitted scope must fail closed, never open. */
  actorScope: "ALL" | "SHARED";
}
interface AddedFolders {
  foldersAdded: number;
  documentsAdded: number;
  sourceDocumentIds: string[];
  promptDocs: Array<{
    id: string;
    name: string;
    contentType: string | null;
  }>;
  auditCreatedFolders: Array<{
    id: string;
    name: string;
    parentFolderName: string | null;
  }>;
  auditAddedDocuments: Array<{
    id: string;
    name: string;
    folderName: string | null;
  }>;
}
const EMPTY_RESULT: AddedFolders = {
  foldersAdded: 0,
  documentsAdded: 0,
  sourceDocumentIds: [],
  promptDocs: [],
  auditCreatedFolders: [],
  auditAddedDocuments: [],
};
/** Copy library folders + docs into a dataroom in one transaction. */
export async function addFoldersWithContents({
  organizationId,
  dataRoomId,
  folderIds,
  ownerId,
  targetFolderId,
  documentIds,
  sourceSpace = "library",
  client = db,
  actorScope,
}: FolderAddition): Promise<AddedFolders> {
  if (folderIds.length === 0) {
    return EMPTY_RESULT;
  }
  // Reads + writes in one Tx snapshot.
  let targetFolderName: string | null = null;
  let foldersAdded = 0;
  let documentsAdded = 0;
  const auditCreatedFolders: AddedFolders["auditCreatedFolders"] = [];
  const auditAddedDocuments: AddedFolders["auditAddedDocuments"] = [];
  let syncFolderItems: Array<{
    roomFolderId: string;
    parentRoomFolderId: string | null;
  }> = [];
  const syncDocumentItems: Array<{
    documentId: string;
    roomFolderId: string | null;
  }> = [];
  let sourceDocumentIds: string[] = [];
  const isPersonal = sourceSpace === "personal";
  const sourceSpaceType = isPersonal ? "PERSONAL" : "LIBRARY";
  await client.transaction(async (tx) => {
    await lockWritableRoomTx(tx, dataRoomId, organizationId);
    const folders = await tx.query.node.findMany({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            inArray(t.id, folderIds),
            eq(t.organizationId, organizationId),
            eq(t.spaceType, sourceSpaceType),
            ...(isPersonal ? [eq(t.ownerId, ownerId)] : []),
            eq(t.nodeType, "FOLDER"),
            eq(t.status, "active"),
          ),
      },
    });
    if (folders.length !== folderIds.length) {
      throw new Error(
        "Some folders were not found or you don't have permission to add them",
      );
    }
    const { rows: descendantClosureRows } = await tx.execute<{
      id: string;
    }>(sql`WITH RECURSIVE down AS (
        SELECT id, 0 AS depth FROM node WHERE id IN (${sqlTextList(folderIds)})
          AND "organizationId" = ${organizationId} AND "spaceType" = ${sourceSpaceType}
          AND ${isPersonal ? sql`"ownerId" = ${ownerId}` : sql`1 = 1`}
          AND "nodeType" = 'FOLDER' AND "status" = 'active'
        UNION ALL
        SELECT n.id, d.depth + 1 FROM node n JOIN down d ON n."parentId" = d.id
          WHERE n."organizationId" = ${organizationId} AND n."spaceType" = ${sourceSpaceType}
            AND ${isPersonal ? sql`n."ownerId" = ${ownerId}` : sql`1 = 1`}
            AND n."nodeType" = 'FOLDER' AND n."status" = 'active'
            AND d.depth < ${MAX_TREE_DEPTH}
      ) SELECT id FROM down`);
    const descendantIds = descendantClosureRows.map(
      (descendantClosureRow) => descendantClosureRow.id,
    );
    const uniqueFolderIds = Array.from(
      new Set([...folderIds, ...descendantIds]),
    );
    const folderDetailsRows = await tx.query.node.findMany({
      columns: { id: true, parentId: true, name: true },
      where: {
        RAW: (t) =>
          andAll(
            inArray(t.id, uniqueFolderIds),
            eq(t.organizationId, organizationId),
            eq(t.spaceType, sourceSpaceType),
            ...(isPersonal ? [eq(t.ownerId, ownerId)] : []),
            eq(t.nodeType, "FOLDER"),
            eq(t.status, "active"),
          ),
      },
    });
    const folderDetails = folderDetailsRows.map((n) => ({
      id: n.id,
      name: n.name,
      parentId: n.parentId,
    }));
    const docNodes = await tx.query.node.findMany({
      columns: { id: true, documentId: true, parentId: true, name: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.organizationId, organizationId),
            eq(t.spaceType, sourceSpaceType),
            ...(isPersonal ? [eq(t.ownerId, ownerId)] : []),
            eq(t.nodeType, "DOCUMENT"),
            eq(t.status, "active"),
            inArray(t.parentId, uniqueFolderIds),
            ...(documentIds !== undefined
              ? [
                  documentIds.length > 0
                    ? inArray(t.documentId, documentIds)
                    : sql`false`,
                ]
              : []),
          ),
      },
    });
    const documents = docNodes
      .filter((n) => n.documentId)
      .map((n) => ({
        id: defined(n.documentId),
        name: n.name,
        parentId: n.parentId,
      }));
    const documentById = new Map(
      documents.map((doc) => [doc.id, doc] as const),
    );
    sourceDocumentIds = documents.map((doc) => doc.id);
    // Staged documents must be visible to the actor (library space is
    // Placement facts are loaded for the whole set, then decided per doc.
    if (sourceDocumentIds.length > 0) {
      const owners = await tx.query.document.findMany({
        columns: { id: true, ownerId: true },
        where: { id: { in: sourceDocumentIds }, organizationId },
      });
      if (owners.length > 0) {
        const docIds = owners.map((doc) => doc.id);
        const personalOnly = await personalOnlyDocumentIds(
          tx,
          docIds,
          organizationId,
        );
        const personalOwned = personalOnly.size
          ? await ownerPlacedDocumentIds(
              tx,
              [...personalOnly],
              ownerId,
              organizationId,
            )
          : new Set<string>();
        let libraryPlaced = new Set<string>();
        let linkedRoom = new Set<string>();
        if (actorScope === "SHARED") {
          libraryPlaced = await libraryPlacedDocIds(tx, docIds, {
            organizationId,
          });
          const roomCheck = owners
            .filter(
              (doc) =>
                !personalOnly.has(doc.id) &&
                doc.ownerId !== ownerId &&
                !libraryPlaced.has(doc.id),
            )
            .map((doc) => doc.id);
          if (roomCheck.length > 0) {
            const linked = await tx
              .select({ documentId: node.documentId })
              .from(node)
              .where(
                andAll(
                  inArray(node.documentId, roomCheck),
                  eq(node.organizationId, organizationId),
                  eq(node.spaceType, "DATAROOM"),
                  eq(node.nodeType, "DOCUMENT"),
                  eq(node.status, "active"),
                  notExists(
                    tx
                      .select({ one: sql`1` })
                      .from(dataRoomExcludedMember)
                      .where(
                        andAll(
                          eq(
                            dataRoomExcludedMember.dataRoomId,
                            node.dataRoomId,
                          ),
                          eq(dataRoomExcludedMember.userId, ownerId),
                        ),
                      ),
                  ),
                ),
              );
            linkedRoom = new Set(
              linked.flatMap((row) => (row.documentId ? [row.documentId] : [])),
            );
          }
        }
        for (const doc of owners) {
          if (
            !isDocumentVisibleToActor({
              personalOnly: personalOnly.has(doc.id),
              personalOwned: personalOwned.has(doc.id),
              ownerId: doc.ownerId,
              userId: ownerId,
              scope: actorScope,
              inLibrary: libraryPlaced.has(doc.id),
              linkedRoom: linkedRoom.has(doc.id),
            })
          ) {
            throw new Error(
              "Some folders were not found or you don't have permission to add them",
            );
          }
        }
      }
    }
    if (targetFolderId) {
      const targetFolder = await tx.query.node.findFirst({
        columns: { name: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.id, targetFolderId),
              eq(t.dataRoomId, dataRoomId),
              eq(t.spaceType, "DATAROOM"),
              eq(t.nodeType, "FOLDER"),
              eq(t.status, "active"),
            ),
        },
      });
      if (!targetFolder) {
        throw new Error("Destination folder not found in this dataroom");
      }
      targetFolderName = targetFolder.name;
    }
    const copy = await copyRoomSubtree(tx, {
      dataRoomId,
      organizationId,
      ownerId,
      sourceFolders: folderDetails,
      targetParentFolderId: targetFolderId ?? null,
    });
    foldersAdded = copy.createdFolders.length;
    syncFolderItems = copy.folderPermissionSync;
    const folderNameById = new Map<string, string>();
    if (targetFolderId && targetFolderName) {
      folderNameById.set(targetFolderId, targetFolderName);
    }
    for (const folder of copy.createdFolders) {
      auditCreatedFolders.push({
        id: folder.id,
        name: folder.name,
        parentFolderName: folder.parentId
          ? (folderNameById.get(folder.parentId) ?? null)
          : null,
      });
      folderNameById.set(folder.id, folder.name);
    }
    const groupedByTargetFolder = new Map<string, string[]>();
    for (const doc of documents) {
      const targetId = doc.parentId
        ? copy.sourceIdToTargetId.get(doc.parentId)
        : undefined;
      if (!targetId) continue;
      const list = groupedByTargetFolder.get(targetId) ?? [];
      list.push(doc.id);
      groupedByTargetFolder.set(targetId, list);
    }
    if (groupedByTargetFolder.size > 0) {
      for (const [targetId, docIds] of groupedByTargetFolder) {
        const up = await upsertDocsInFolderTx(tx, {
          organizationId,
          dataRoomId,
          documentIds: docIds,
          targetFolderId: targetId,
          moveActive: true,
          ...(isPersonal ? { allowPersonalOwnerId: ownerId } : {}),
        });
        if (!up.ok) throw new Error(up.error);
        documentsAdded += up.addedCount;
        for (const docId of up.processedDocumentIds) {
          syncDocumentItems.push({ documentId: docId, roomFolderId: targetId });
          const doc = documentById.get(docId);
          auditAddedDocuments.push({
            id: docId,
            name: doc?.name ?? docId,
            folderName: folderNameById.get(targetId) ?? null,
          });
        }
      }
    }
    // Same transaction as the placements: see syncNewContentLinkPerms.
    await syncNewContentLinkPerms({
      client: tx,
      dataRoomId,
      folders: syncFolderItems,
      documents: syncDocumentItems,
    });
  });
  const promptDocs = await loadLinkPermissionDocs(
    organizationId,
    dataRoomId,
    syncDocumentItems.map((item) => item.documentId),
  );
  return {
    foldersAdded,
    documentsAdded,
    sourceDocumentIds,
    promptDocs,
    auditCreatedFolders,
    auditAddedDocuments,
  };
}
