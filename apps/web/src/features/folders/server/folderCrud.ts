import "server-only";

import { eq, inArray, type TxClient } from "@hvelv/db";

import type { FolderDbStatus } from "@/lib/constants";
import { andAll } from "@/lib/db/sqlPredicates";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";
import type { ObjectDispatchSubject } from "@/lib/webhooks/objectDispatch";

import {
  createFolderInScope,
  moveFolderInScope,
  type FolderDedupeMode,
  type FolderOutcome,
  type FolderScope,
} from "./folderScopeCore";

export type {
  FolderDedupeMode,
  FolderError,
  FolderOutcome,
} from "./folderScopeCore";

export interface FolderRecord {
  id: string;
  name: string;
  parentId: string | null;
  organizationId: string;
  createdAt: Date;
  updatedAt: Date;
}

export async function createFolderCore(params: {
  organizationId: string;
  ownerId: string;
  name: string;
  parentId: string | null;
  status?: FolderDbStatus | undefined;
  tags?: string[] | undefined;
  dedupe: FolderDedupeMode;
  beforeNodeId?: string | null | undefined;
  afterNodeId?: string | null | undefined;
  intoSectionId?: string | null | undefined;
  userId?: string | null | undefined;
}): Promise<
  FolderOutcome<{ folder: FolderRecord; dispatch: Dispatch | null }>
> {
  const scope: FolderScope = {
    spaceType: "LIBRARY",
    organizationId: params.organizationId,
  };
  const result = await createFolderInScope(scope, params, {
    // LIBRARY scope and sections are dataroom-only, so reject placement here.
    assertPlacement: (intoSectionId) =>
      intoSectionId ? "invalid_placement" : null,
    beforeTx: async (tx) => {
      const { claimCapTx } = await import("@/features/billing/server");
      try {
        await claimCapTx(tx, params.organizationId, "folders");
        return null;
      } catch (error) {
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          (error as { code?: string | undefined }).code === "exceeded_limit"
        ) {
          return "limit_exceeded";
        }
        throw error;
      }
    },
  });
  if (!result.ok) return result;
  const { folder, dispatch } = result.data;
  return {
    ok: true,
    data: {
      folder: {
        id: folder.id,
        name: folder.name,
        parentId: folder.parentId,
        organizationId: folder.organizationId,
        createdAt: folder.createdAt,
        updatedAt: folder.updatedAt,
      },
      dispatch,
    },
  };
}

export async function moveFolderCore(
  tx: TxClient,
  params: {
    organizationId: string;
    folderId: string;
    newParentId?: string | null | undefined;
    newName?: string | undefined;
    dedupe: FolderDedupeMode;
    userId?: string | null | undefined;
  },
): Promise<
  FolderOutcome<{
    folder: FolderRecord;
    folderSubject: ObjectDispatchSubject | null;
    updatedFields: string[];
  }>
> {
  const scope: FolderScope = {
    spaceType: "LIBRARY",
    organizationId: params.organizationId,
  };
  const result = await moveFolderInScope(tx, scope, params);
  if (!result.ok) return result;
  const { folder, folderSubject, updatedFields } = result.data;
  return {
    ok: true,
    data: {
      folder: {
        id: folder.id,
        name: folder.name,
        parentId: folder.parentId,
        organizationId: folder.organizationId,
        createdAt: folder.createdAt,
        updatedAt: folder.updatedAt,
      },
      folderSubject,
      updatedFields,
    },
  };
}

export interface TrashFolder {
  id: string;
  actorId?: string | undefined;
}

/** Soft-trash the subtree and document entities left with no active placement; multi-placement docs stay active. */
export async function trashFolderTreeCore(
  tx: TxClient,
  params: { organizationId: string; folder: TrashFolder },
): Promise<string[]> {
  const { organizationId, folder } = params;
  const { lockSubtreeFolders, scopedDescendantIds } =
    await import("@/features/content/server");
  const { trashNode } = await import("@/features/content/server");
  const { trashOrphanRoomDocs } = await import("@/features/datarooms/server");

  // Same order as trashNode/moveNode: parent advisory first, then rows.
  // Taking subtree rows first deadlocks against a concurrent move.
  const parentRow = await tx.query.node.findFirst({
    columns: { parentId: true },
    where: { id: folder.id },
  });
  const { lockNodeParents } = await import("@/features/content/server");
  if (parentRow) {
    await lockNodeParents(tx, { spaceType: "LIBRARY", organizationId }, [
      parentRow.parentId ?? null,
    ]);
  }
  // Lock before snapshot+guard: an agreement upload into a descendant must
  // serialize behind this trash, not slip past the guard uncounted.
  await lockSubtreeFolders(tx, folder.id);
  const descendantIds = await scopedDescendantIds(
    tx,
    { space: "LIBRARY", organizationId },
    [folder.id],
  );
  const affectedDocIds: string[] = [];
  if (descendantIds.length > 0) {
    const docNodes = await tx.query.node.findMany({
      columns: { documentId: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.organizationId, organizationId),
            eq(t.spaceType, "LIBRARY"),
            eq(t.nodeType, "DOCUMENT"),
            inArray(t.id, descendantIds),
          ),
      },
    });
    for (const n of docNodes) {
      if (n.documentId) affectedDocIds.push(n.documentId);
    }
  }

  // Agreements are protected in the library and in the room; trashing the
  // folder that holds one would destroy it from the other screen.
  if (affectedDocIds.length > 0) {
    const { agreementTrashError } =
      await import("@/features/agreements/server");
    const documents = await tx.query.document.findMany({
      columns: { id: true, name: true, isAgreement: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.organizationId, organizationId),
            inArray(t.id, affectedDocIds),
          ),
      },
    });
    const blocked = agreementTrashError(documents);
    if (blocked) throw new AgreementTrashBlockedError(blocked);
  }

  await trashNode(tx, { nodeId: folder.id, actorId: folder.actorId });
  await trashOrphanRoomDocs(organizationId, affectedDocIds, tx);
  return descendantIds;
}

export class AgreementTrashBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AgreementTrashBlockedError";
  }
}

export class RestoreParentMissingError extends Error {
  constructor(folderName: string) {
    super(
      `Cannot restore folder "${folderName}": its original parent folder has been deleted.`,
    );
    this.name = "RestoreParentMissingError";
  }
}

export async function restoreFolderTreeCore(
  tx: TxClient,
  params: {
    organizationId: string;
    folderId: string;
    actorId?: string | undefined;
  },
): Promise<FolderOutcome<{ folder: FolderRecord }>> {
  const { organizationId, folderId, actorId } = params;
  const { resolveRestoreNames, restoreNode } =
    await import("@/features/content/server");
  const { scopedDescendantIds } = await import("@/features/content/server");
  const { reactivatePlacedDocs } = await import("@/features/datarooms/server");

  // A restore re-activates folders, so it consumes the folder quota again.
  const { claimCapTx } = await import("@/features/billing/server");
  // The whole subtree comes back, so every trashed folder in it counts.
  const subtreeIds = await scopedDescendantIds(
    tx,
    { space: "LIBRARY", organizationId },
    [folderId],
  );
  const restoringFolderIds = subtreeIds.length
    ? await tx.query.node.findMany({
        columns: { id: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.organizationId, organizationId),
              eq(t.spaceType, "LIBRARY"),
              eq(t.nodeType, "FOLDER"),
              eq(t.status, "trashed"),
              inArray(t.id, subtreeIds),
            ),
        },
      })
    : [];
  if (restoringFolderIds.length > 0) {
    await claimCapTx(tx, organizationId, "folders", restoringFolderIds.length);
  }

  // Rename collisions BEFORE restoreNode: partial unique indexes abort the whole
  // restore on the first clash.
  await resolveRestoreNames(tx, { spaceType: "LIBRARY", organizationId }, [
    folderId,
  ]);
  await restoreNode(tx, { nodeId: folderId, actorId });

  // Clear the orphan soft-delete now that placements are active again.
  const descendantIds = await scopedDescendantIds(
    tx,
    { space: "LIBRARY", organizationId },
    [folderId],
  );
  if (descendantIds.length > 0) {
    const docNodes = await tx.query.node.findMany({
      columns: { documentId: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.organizationId, organizationId),
            eq(t.spaceType, "LIBRARY"),
            eq(t.nodeType, "DOCUMENT"),
            inArray(t.id, descendantIds),
          ),
      },
    });
    const docIds = [
      ...new Set(
        docNodes
          .map((n) => n.documentId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    await reactivatePlacedDocs(organizationId, docIds, tx);
  }

  const [folder] = await tx.query.node.findMany({
    columns: {
      id: true,
      name: true,
      parentId: true,
      organizationId: true,
      createdAt: true,
      updatedAt: true,
    },
    where: { RAW: (t) => eq(t.id, folderId) },
    limit: 1,
  });

  if (!folder) {
    return { ok: false, error: "not_found" };
  }

  return { ok: true, data: { folder } };
}
