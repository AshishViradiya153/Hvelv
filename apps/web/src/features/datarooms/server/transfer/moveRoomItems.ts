import "server-only";

import { db, eq, inArray } from "@hvelv/db";

import {
  filterTopmostIds,
  moveNode,
  rebalanceRanks,
} from "@/features/content/server";
import { getParentFolderNames } from "@/features/datarooms/server/queries/roomTasks";
import {
  dataroomWritableError,
  type RoomActor,
} from "@/features/datarooms/server/rooms/orgAccess";
import { lockWritableRoomTx } from "@/features/datarooms/server/rooms/roomLocks";
import {
  auditDocsMoved,
  auditFoldersMoved,
} from "@/lib/audit/dataroomAdminAudit";
import { andAll } from "@/lib/db/sqlPredicates";
import { defined } from "@/lib/defined";

export type RoomMove = { ok: true } | { ok: false; error: string };

export type MoveRoomItemsOptions = {
  dataRoomId: string;
  organizationId: string;
  documentIds: string[];
  folderIds: string[];
  targetFolderId: string | null;
  user: { id: string; name: string; email: string };
  actor: RoomActor;
};

/** Folder name used in the audit trail; null means the room root. */
async function resolveTargetFolderName(
  dataRoomId: string,
  targetFolderId: string | null,
): Promise<string | null> {
  if (!targetFolderId) return null;
  const folder = await db.query.node.findFirst({
    columns: { name: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.dataRoomId, dataRoomId),
          eq(t.spaceType, "DATAROOM"),
          eq(t.nodeType, "FOLDER"),
          eq(t.status, "active"),
          eq(t.id, targetFolderId),
        ),
    },
  });
  return folder?.name ?? null;
}

/** Move via `moveNode`: docs by content id, folders by node id, with fractional positions. */
export async function moveRoomItems(
  params: MoveRoomItemsOptions,
): Promise<RoomMove> {
  const { dataRoomId, organizationId, targetFolderId, user, actor } = params;

  const accessError = await dataroomWritableError(
    dataRoomId,
    organizationId,
    actor,
  );
  if (accessError) return { ok: false, error: accessError };

  const documentIds = [...new Set(params.documentIds)];
  const folderIds = [...new Set(params.folderIds)];

  const targetFolderName = await resolveTargetFolderName(
    dataRoomId,
    targetFolderId,
  );
  if (targetFolderId && !targetFolderName) {
    return { ok: false, error: "Target folder not found" };
  }

  const [docNodes, folderNodes] = await Promise.all([
    documentIds.length > 0
      ? db.query.node.findMany({
          columns: { id: true, documentId: true, parentId: true },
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
          with: { document: { columns: { id: true, name: true } } },
        })
      : Promise.resolve([]),
    folderIds.length > 0
      ? db.query.node.findMany({
          columns: { id: true, name: true, parentId: true },
          where: {
            RAW: (t) =>
              andAll(
                eq(t.dataRoomId, dataRoomId),
                eq(t.spaceType, "DATAROOM"),
                eq(t.nodeType, "FOLDER"),
                eq(t.status, "active"),
                inArray(t.id, folderIds),
              ),
          },
        })
      : Promise.resolve([]),
  ]);

  // Validate by distinct content ids, not row count: one document may have several placements.
  const foundDocumentIds = new Set(
    docNodes.map((n) => n.documentId).filter((id): id is string => !!id),
  );
  if (foundDocumentIds.size !== documentIds.length) {
    return {
      ok: false,
      error: "Some documents were not found in this dataroom",
    };
  }
  if (folderNodes.length !== folderIds.length) {
    return { ok: false, error: "Some folders were not found in this dataroom" };
  }

  const parentIds = [
    ...new Set(
      [...docNodes, ...folderNodes]
        .map((n) => n.parentId)
        .filter((id): id is string => !!id),
    ),
  ];
  const parentNames = await getParentFolderNames(dataRoomId, parentIds);

  // Only re-parent the topmost selected folders: a folder and its selected
  // descendant would otherwise both move, flattening the descendant.
  const topmostFolderIds = new Set(
    await filterTopmostIds(db, { space: "DATAROOM", dataRoomId }, folderIds),
  );
  await db.transaction(async (tx) => {
    await lockWritableRoomTx(tx, dataRoomId, organizationId);
    for (const node of docNodes) {
      await moveNode(tx, {
        nodeId: node.id,
        parentId: targetFolderId,
        deferRanks: true,
      });
    }
    for (const folder of folderNodes) {
      if (!topmostFolderIds.has(folder.id)) continue;
      await moveNode(tx, {
        nodeId: folder.id,
        parentId: targetFolderId,
        deferRanks: true,
      });
    }
    // One renumber per affected parent instead of a shift per moved item.
    await rebalanceRanks(
      tx,
      { spaceType: "DATAROOM", dataRoomId, organizationId },
      [
        ...docNodes.map((node) => node.parentId),
        ...folderNodes
          .filter((folder) => topmostFolderIds.has(folder.id))
          .map((folder) => folder.parentId),
        targetFolderId,
      ],
    );
  });

  const movedDocNodes = docNodes.filter(
    (node) => (node.parentId ?? null) !== (targetFolderId ?? null),
  );
  const seenMovedDocs = new Set<string>();
  auditDocsMoved({
    organizationId,
    dataRoomId,
    user,
    documents: movedDocNodes
      .filter((node) => {
        const documentId = defined(node.document).id;
        if (seenMovedDocs.has(documentId)) return false;
        seenMovedDocs.add(documentId);
        return true;
      })
      .map((node) => ({
        id: defined(node.document).id,
        name: defined(node.document).name,
        previousFolderName: node.parentId
          ? (parentNames.get(node.parentId) ?? null)
          : null,
        targetFolderName,
      })),
  });
  auditFoldersMoved({
    organizationId,
    dataRoomId,
    user,
    // Only topmost folders actually re-parented above; skipped descendants
    // moved implicitly with their ancestor and must not false-log.
    folders: folderNodes
      .filter((folder) => topmostFolderIds.has(folder.id))
      .map((folder) => ({
        id: folder.id,
        name: folder.name,
        previousParentFolderName: folder.parentId
          ? (parentNames.get(folder.parentId) ?? null)
          : null,
        targetParentFolderName: targetFolderName,
      })),
  });

  return { ok: true };
}
