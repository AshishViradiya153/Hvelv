import "server-only";

import { and, eq, inArray, type DbOrTx } from "@hvelv/db";
import { document } from "@hvelv/db/schema";

import {
  agreementDeleteError,
  agreementTrashError,
  withAgreementAcceptanceFlags,
} from "@/features/agreements/server";
import {
  moveNode,
  moveNodeAcrossSpaces,
  permanentDeleteNode,
  renameNode,
  resolveRestoreNames,
  restoreNode,
  syncPlacementNames,
  trashNode,
} from "@/features/content/server/nodes/service";
import { subtreeDocuments } from "@/features/content/server/nodes/service/helpers/subtreeDocuments";
import { lockSubtreeFolders } from "@/features/content/server/nodes/service/index.ts";
import {
  reactivatePlacedDocs,
  trashOrphanRoomDocs,
} from "@/features/datarooms/server";
import { ApiError } from "@/lib/api/errors";
import type { FolderDbStatus } from "@/lib/constants";
import { andAll } from "@/lib/db/sqlPredicates";
import {
  deleteOrphanedDocuments,
  fetchDocumentCandidates,
} from "@/lib/deletion/orphanedDocuments";
import { withPreservedExt } from "@/lib/utils/file/fileNameParts";

export async function loadOwnedPersonalNode(
  dbOrTx: DbOrTx,
  params: {
    organizationId: string;
    ownerId: string;
    nodeId: string;
    status?: FolderDbStatus | undefined;
  },
) {
  return dbOrTx.query.node.findFirst({
    columns: {
      id: true,
      name: true,
      spaceType: true,
      parentId: true,
      dataRoomId: true,
      organizationId: true,
      status: true,
      nodeType: true,
      indexNumber: true,
      documentId: true,
      ownerId: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, params.nodeId),
          eq(t.organizationId, params.organizationId),
          eq(t.spaceType, "PERSONAL"),
          eq(t.ownerId, params.ownerId),
          eq(t.status, params.status ?? "active"),
        ),
    },
  });
}

async function assertNoAgreementInSubtree(
  tx: DbOrTx,
  organizationId: string,
  documentIds: string[],
  mode: "trash" | "delete",
): Promise<void> {
  if (documentIds.length === 0) return;
  const agreements = await tx.query.document.findMany({
    columns: { id: true, name: true, isAgreement: true, isArchived: true },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.id, documentIds),
          eq(t.organizationId, organizationId),
          eq(t.isAgreement, true),
        ),
    },
  });
  // Delete mode must see acceptance history or the retention branch of
  // agreementDeleteError can never fire on this path.
  const guarded =
    mode === "delete"
      ? await withAgreementAcceptanceFlags(tx, agreements)
      : agreements;
  const message =
    mode === "trash"
      ? agreementTrashError(guarded)
      : agreementDeleteError(guarded);
  if (message) {
    throw new ApiError({
      code: mode === "trash" ? "conflict" : "bad_request",
      message,
    });
  }
}

export async function trashPersonalNodeCore(
  tx: DbOrTx,
  params: { organizationId: string; ownerId: string; nodeId: string },
): Promise<void> {
  const owned = await loadOwnedPersonalNode(tx, params);
  if (!owned)
    throw new ApiError({ code: "not_found", message: "Node not found" });
  const subtree = await subtreeDocuments(tx, {
    space: {
      spaceType: "PERSONAL",
      organizationId: params.organizationId,
      ownerId: params.ownerId,
    },
    rootFolderIds: [owned.id],
  });
  await assertNoAgreementInSubtree(
    tx,
    params.organizationId,
    subtree.documentIds,
    "trash",
  );
  await trashNode(tx, { nodeId: owned.id, actorId: params.ownerId });
  await trashOrphanRoomDocs(params.organizationId, subtree.documentIds, tx);
}

export async function restorePersonalNodeCore(
  tx: DbOrTx,
  params: { organizationId: string; ownerId: string; nodeId: string },
): Promise<void> {
  const owned = await loadOwnedPersonalNode(tx, {
    ...params,
    status: "trashed",
  });
  if (!owned)
    throw new ApiError({ code: "not_found", message: "Node not found" });
  const subtree = await subtreeDocuments(tx, {
    space: {
      spaceType: "PERSONAL",
      organizationId: params.organizationId,
      ownerId: params.ownerId,
    },
    rootFolderIds: [owned.id],
  });
  await resolveRestoreNames(
    tx,
    {
      spaceType: "PERSONAL",
      organizationId: params.organizationId,
      ownerId: params.ownerId,
    },
    [owned.id],
  );
  await restoreNode(tx, {
    nodeId: owned.id,
    actorId: params.ownerId,
    skipTrashRecoveryGate: true,
  });
  await reactivatePlacedDocs(params.organizationId, subtree.documentIds, tx);
}

export type PersonalDeletedDocument = {
  id: string;
  name: string;
  storageType: "S3_PATH" | "EXTERNAL";
  originalFilePath: string | null;
  externalUri: string | null;
  DocumentVersions: Array<{
    storageType: "S3_PATH" | "EXTERNAL";
    originalFilePath: string | null;
    externalUri: string | null;
    transcodedFilePath: string | null;
    convertedPdfPath: string | null;
    pages: Array<{ originalPath: string | null }>;
    bucket: string | null;
    region: string | null;
    provider: string | null;
    endpoint: string | null;
    credentialId: string | null;
    keyPrefix: string | null;
    forcePathStyle: boolean | null;
  }>;
};

export async function destroyPersonalNodeCore(
  tx: DbOrTx,
  params: { organizationId: string; ownerId: string; nodeId: string },
): Promise<PersonalDeletedDocument[]> {
  const owned = await loadOwnedPersonalNode(tx, {
    ...params,
    status: "trashed",
  });
  if (!owned)
    throw new ApiError({ code: "not_found", message: "Node not found" });

  const subtree = await subtreeDocuments(tx, {
    space: {
      spaceType: "PERSONAL",
      organizationId: params.organizationId,
      ownerId: params.ownerId,
    },
    rootFolderIds: [owned.id],
  });

  await assertNoAgreementInSubtree(
    tx,
    params.organizationId,
    subtree.documentIds,
    "delete",
  );

  const candidates = await fetchDocumentCandidates(
    tx,
    params.organizationId,
    subtree.documentIds,
  );

  await permanentDeleteNode(tx, { nodeId: owned.id });

  return deleteOrphanedDocuments(tx, params.organizationId, candidates);
}

export async function renamePersonalNodeCore(
  tx: DbOrTx,
  params: {
    organizationId: string;
    ownerId: string;
    nodeId: string;
    name: string;
  },
): Promise<{ id: string; name: string }> {
  const owned = await loadOwnedPersonalNode(tx, params);
  if (!owned)
    throw new ApiError({ code: "not_found", message: "Node not found" });
  const finalName =
    owned.nodeType === "DOCUMENT"
      ? withPreservedExt(owned.name, params.name)
      : params.name;
  if (owned.nodeType === "DOCUMENT" && owned.documentId) {
    await tx
      .update(document)
      .set({ name: finalName, updatedAt: new Date() })
      .where(
        and(
          eq(document.id, owned.documentId),
          eq(document.organizationId, params.organizationId),
        ),
      );
  }
  await renameNode(tx, {
    nodeId: owned.id,
    name: finalName,
    overridden: owned.nodeType !== "DOCUMENT",
    actorId: params.ownerId,
  });
  if (owned.nodeType === "DOCUMENT" && owned.documentId) {
    await syncPlacementNames(tx, {
      documentId: owned.documentId,
      organizationId: params.organizationId,
      name: finalName,
    });
  }
  return { id: owned.id, name: finalName };
}

export async function movePersonalNodeCore(
  tx: DbOrTx,
  params: {
    organizationId: string;
    ownerId: string;
    nodeId: string;
    parentId: string | null;
  },
): Promise<void> {
  const owned = await loadOwnedPersonalNode(tx, params);
  if (!owned)
    throw new ApiError({ code: "not_found", message: "Node not found" });
  if (params.parentId) {
    const parent = await loadOwnedPersonalNode(tx, {
      organizationId: params.organizationId,
      ownerId: params.ownerId,
      nodeId: params.parentId,
    });
    if (!parent || parent.nodeType !== "FOLDER") {
      throw new ApiError({
        code: "not_found",
        message: "Destination folder not found",
      });
    }
  }
  await moveNode(tx, { nodeId: owned.id, parentId: params.parentId });
  if (owned.nodeType === "DOCUMENT" && owned.documentId) {
    const moved = await loadOwnedPersonalNode(tx, {
      organizationId: params.organizationId,
      ownerId: params.ownerId,
      nodeId: owned.id,
    });
    if (moved && moved.name !== owned.name) {
      await tx
        .update(document)
        .set({ name: moved.name, updatedAt: new Date() })
        .where(
          and(
            eq(document.id, owned.documentId),
            eq(document.organizationId, params.organizationId),
          ),
        );
      await syncPlacementNames(tx, {
        documentId: owned.documentId,
        organizationId: params.organizationId,
        name: moved.name,
      });
    }
  }
}

export async function movePersonalToLibrary(
  tx: DbOrTx,
  params: {
    organizationId: string;
    ownerId: string;
    nodeId: string;
    parentId: string | null;
    scope?: "ALL" | "SHARED" | undefined;
  },
): Promise<void> {
  const owned = await loadOwnedPersonalNode(tx, params);
  if (!owned)
    throw new ApiError({ code: "not_found", message: "Node not found" });

  // Pool-neutral: the org count already includes PERSONAL+LIBRARY
  // placements, so asserting a delta here double-counts (mirrors
  // moveLibraryToPersonal, which asserts nothing).
  await moveNodeAcrossSpaces(tx, {
    nodeId: owned.id,
    targetScope: {
      spaceType: "LIBRARY",
      organizationId: params.organizationId,
    },
    parentId: params.parentId,
    libraryOwnerId: params.ownerId,
  });
  if (owned.nodeType === "DOCUMENT" && owned.documentId) {
    await syncMovedDocumentName(tx, params, owned);
  }
}

async function syncMovedDocumentName(
  tx: DbOrTx,
  params: { organizationId: string; nodeId: string },
  owned: { name: string; documentId: string | null },
): Promise<void> {
  if (!owned.documentId) return;
  const moved = await tx.query.node.findFirst({
    columns: { name: true },
    where: { id: params.nodeId },
  });
  if (!moved || moved.name === owned.name) return;
  await tx
    .update(document)
    .set({ name: moved.name, updatedAt: new Date() })
    .where(
      and(
        eq(document.id, owned.documentId),
        eq(document.organizationId, params.organizationId),
      ),
    );
  await syncPlacementNames(tx, {
    documentId: owned.documentId,
    organizationId: params.organizationId,
    name: moved.name,
  });
}

async function ownsLibraryItem(
  tx: DbOrTx,
  row: {
    id: string;
    nodeType: string;
    documentId: string | null;
    ownerId: string | null;
  },
  params: { organizationId: string; ownerId: string },
): Promise<boolean> {
  if (row.nodeType === "DOCUMENT") {
    if (!row.documentId) return false;
    const doc = await tx.query.document.findFirst({
      columns: { ownerId: true },
      where: { id: row.documentId, organizationId: params.organizationId },
    });
    return doc?.ownerId === params.ownerId;
  }
  if (row.ownerId !== params.ownerId) return false;
  const { documentIds } = await subtreeDocuments(tx, {
    space: { spaceType: "LIBRARY", organizationId: params.organizationId },
    rootFolderIds: [row.id],
  });
  if (documentIds.length === 0) return true;
  const docs = await tx.query.document.findMany({
    columns: { ownerId: true },
    where: { id: { in: documentIds }, organizationId: params.organizationId },
  });
  return (
    docs.length === documentIds.length &&
    docs.every((doc) => doc.ownerId === params.ownerId)
  );
}

export async function moveLibraryToPersonal(
  tx: DbOrTx,
  params: {
    organizationId: string;
    ownerId: string;
    scope: "ALL" | "SHARED";
    nodeId: string;
    parentId: string | null;
    expectedNodeType?: "FOLDER" | "DOCUMENT" | undefined;
  },
): Promise<void> {
  const row = await tx.query.node.findFirst({
    columns: {
      id: true,
      spaceType: true,
      status: true,
      nodeType: true,
      name: true,
      documentId: true,
      ownerId: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, params.nodeId),
          eq(t.organizationId, params.organizationId),
          eq(t.spaceType, "LIBRARY"),
          eq(t.status, "active"),
        ),
    },
  });
  if (!row || row.nodeType === "SECTION")
    throw new ApiError({ code: "not_found", message: "Node not found" });
  if (params.expectedNodeType && row.nodeType !== params.expectedNodeType) {
    throw new ApiError({ code: "not_found", message: "Node not found" });
  }
  // Moving to Personal hides it from the team: non-admins may move only what
  // they own, judged under the subtree locks so nothing is added meanwhile.
  const seesAll = params.scope === "ALL";
  if (!seesAll) {
    await lockSubtreeFolders(tx, row.id);
  }
  if (!seesAll && !(await ownsLibraryItem(tx, row, params))) {
    throw new ApiError({
      code: "forbidden",
      message:
        "Only the owner or an admin can move this item to Personal Documents.",
    });
  }
  // Agreements carry legal retention duties and cannot live in personal
  // space (creation paths refuse personal agreements the same way).
  const subtreeDocIds =
    row.nodeType === "DOCUMENT" && row.documentId
      ? [row.documentId]
      : (
          await subtreeDocuments(tx, {
            space: {
              spaceType: "LIBRARY",
              organizationId: params.organizationId,
            },
            rootFolderIds: [row.id],
          })
        ).documentIds;
  if (subtreeDocIds.length > 0) {
    const agreement = await tx.query.document.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            inArray(t.id, subtreeDocIds),
            eq(t.organizationId, params.organizationId),
            eq(t.isAgreement, true),
          ),
      },
    });
    if (agreement) {
      throw new ApiError({
        code: "bad_request",
        message: "Agreements cannot move to a personal space",
      });
    }
  }
  await moveNodeAcrossSpaces(tx, {
    nodeId: params.nodeId,
    targetScope: {
      spaceType: "PERSONAL",
      organizationId: params.organizationId,
      ownerId: params.ownerId,
    },
    parentId: params.parentId,
  });
  if (row.nodeType === "DOCUMENT" && row.documentId) {
    await syncMovedDocumentName(tx, params, {
      name: row.name,
      documentId: row.documentId,
    });
  }
}
