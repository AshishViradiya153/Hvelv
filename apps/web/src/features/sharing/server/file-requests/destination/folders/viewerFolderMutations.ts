import "server-only";

import { db, eq } from "@hvelv/db";
import { node } from "@hvelv/db/schema";

import { claimCapTx } from "@/features/billing/server";
import {
  folderInDestTree,
  isViewerOwnedFolderAncestry,
  type FolderWalkExecutor,
} from "@/features/sharing/server/file-requests/destination/access/viewerFolderAccess";
import { ApiError } from "@/lib/api/errors";
import { andAll } from "@/lib/db/sqlPredicates";

import {
  ViewerFolderConflictError,
  ViewerFolderNotEmptyError,
  ViewerFolderNotFoundError,
  type FolderTargetRow,
} from "./shared";
import { loadActiveFolder, validFolderName } from "./viewerFolderShared";

/** Destination tree, or viewer-owned ancestry at org/room root. */
export async function assertFolderInDestination(opts: {
  organizationId: string;
  folder: FolderTargetRow;
  destinationFolderId: string | null;
  dataRoomId: string | null;
  viewerId: string;
  /** When true, require this viewer created the folder (rename/delete). */
  requireOwned?: boolean | undefined;
  /** Transaction client: ancestry is then read under the caller's locks. */
  client?: FolderWalkExecutor | undefined;
}): Promise<void> {
  const { folder, dataRoomId, destinationFolderId, viewerId } = opts;
  if (dataRoomId) {
    if (folder.spaceType !== "DATAROOM" || folder.dataRoomId !== dataRoomId) {
      throw new ViewerFolderNotFoundError();
    }
  } else if (folder.spaceType !== "LIBRARY") {
    throw new ViewerFolderNotFoundError();
  }

  if (destinationFolderId) {
    const ok = await folderInDestTree({
      organizationId: opts.organizationId,
      folderId: folder.id,
      destinationFolderId,
      dataRoomId,
      client: opts.client,
    });
    if (!ok) throw new ViewerFolderNotFoundError();
  } else {
    const owned = await isViewerOwnedFolderAncestry({
      organizationId: opts.organizationId,
      parentId: folder.parentId,
      uploadedByViewerId: folder.uploadedByViewerId,
      viewerId,
      dataRoomId,
      client: opts.client,
    });
    if (!owned) throw new ViewerFolderNotFoundError();
  }

  if (opts.requireOwned && folder.uploadedByViewerId !== viewerId) {
    throw new ApiError({
      code: "forbidden",
      message: "You can only manage folders you created",
    });
  }
}

/** Create under dest. `uploadedByViewerId` keeps empty folders visible. */
export async function createViewerFolderRow(opts: {
  organizationId: string;
  viewerId: string;
  actorUserId: string | null;
  name: string;
  parentId: string | null;
  destinationFolderId: string | null;
  dataRoomId: string | null;
}): Promise<{ id: string; name: string; parentId: string | null }> {
  const raw = validFolderName(opts.name);

  const { createNode, mapNodeWriteError, NodeNameConflictError } =
    await import("@/features/content/server");

  const effectiveParentId = opts.parentId ?? opts.destinationFolderId ?? null;
  if (effectiveParentId) {
    const parent = await loadActiveFolder(
      opts.organizationId,
      effectiveParentId,
    );
    if (!parent) {
      throw new ViewerFolderNotFoundError("Parent folder not found");
    }
    try {
      await assertFolderInDestination({
        organizationId: opts.organizationId,
        folder: parent,
        destinationFolderId: opts.destinationFolderId,
        dataRoomId: opts.dataRoomId,
        viewerId: opts.viewerId,
      });
    } catch (e) {
      // Same 404/403 as for the folder itself, worded for the parent.
      if (e instanceof ApiError) {
        throw new ViewerFolderNotFoundError(
          "Parent folder is not in this destination",
        );
      }
      throw e;
    }
  }

  const scope = opts.dataRoomId
    ? {
        spaceType: "DATAROOM" as const,
        organizationId: opts.organizationId,
        dataRoomId: opts.dataRoomId,
      }
    : { spaceType: "LIBRARY" as const, organizationId: opts.organizationId };

  let folderId: string;
  try {
    folderId = await db.transaction(async (tx) => {
      // Viewer folders land in the billed LIBRARY pool (room folders are
      // unmetered, like member room folders) — claim against the same cap.
      if (!opts.dataRoomId) {
        await claimCapTx(tx, opts.organizationId, "folders");
      }
      // Re-assert destination authority in-tx against a fresh parent read:
      // the pre-tx assert races a concurrent move of the parent subtree.
      if (effectiveParentId) {
        const parentTx = await tx.query.node.findFirst({
          columns: {
            id: true,
            name: true,
            parentId: true,
            nodeType: true,
            spaceType: true,
            dataRoomId: true,
            uploadedByViewerId: true,
          },
          where: {
            RAW: (t) =>
              andAll(
                eq(t.id, effectiveParentId),
                eq(t.organizationId, opts.organizationId),
                eq(t.status, "active"),
              ),
          },
        });
        if (!parentTx) {
          throw new ViewerFolderNotFoundError("Parent folder not found");
        }
        try {
          await assertFolderInDestination({
            organizationId: opts.organizationId,
            folder: {
              id: parentTx.id,
              name: parentTx.name,
              parentId: parentTx.parentId ?? null,
              nodeType: parentTx.nodeType,
              spaceType: parentTx.spaceType,
              dataRoomId: parentTx.dataRoomId ?? null,
              uploadedByViewerId: parentTx.uploadedByViewerId ?? null,
            },
            destinationFolderId: opts.destinationFolderId,
            dataRoomId: opts.dataRoomId,
            viewerId: opts.viewerId,
            client: tx,
          });
        } catch (e) {
          if (e instanceof ApiError) {
            throw new ViewerFolderNotFoundError(
              "Parent folder is not in this destination",
            );
          }
          throw e;
        }
      }
      const id = await createNode(tx, {
        scope,
        nodeType: "FOLDER",
        name: raw,
        parentId: effectiveParentId,
        actorId: opts.actorUserId ?? undefined,
      });
      await tx
        .update(node)
        .set({ uploadedByViewerId: opts.viewerId })
        .where(
          andAll(eq(node.id, id), eq(node.organizationId, opts.organizationId)),
        );
      if (opts.dataRoomId) {
        // Like a visitor's uploads: hidden from every room link until the team
        // shares it, written in the same transaction (see syncNewContentLinkPerms).
        const { syncNewContentLinkPerms } =
          await import("@/features/sharing/server");
        await syncNewContentLinkPerms({
          client: tx,
          dataRoomId: opts.dataRoomId,
          folders: [
            { roomFolderId: id, parentRoomFolderId: effectiveParentId },
          ],
          hideFromAllLinks: true,
        });
      }
      return id;
    });
  } catch (e) {
    if (e instanceof NodeNameConflictError) {
      throw new ViewerFolderConflictError(raw);
    }
    const kind = mapNodeWriteError(e);
    if (kind === "conflict") {
      throw new ViewerFolderConflictError(raw);
    }
    throw e;
  }

  return { id: folderId, name: raw, parentId: effectiveParentId };
}

export async function renameViewerFolderRow(opts: {
  organizationId: string;
  viewerId: string;
  actorUserId: string | null;
  folderId: string;
  name: string;
  destinationFolderId: string | null;
  dataRoomId: string | null;
}): Promise<{ id: string; name: string; previousName: string }> {
  const trimmed = validFolderName(opts.name);

  const folder = await loadActiveFolder(opts.organizationId, opts.folderId);
  if (!folder) throw new ViewerFolderNotFoundError();
  await assertFolderInDestination({
    organizationId: opts.organizationId,
    folder,
    destinationFolderId: opts.destinationFolderId,
    dataRoomId: opts.dataRoomId,
    viewerId: opts.viewerId,
    requireOwned: true,
  });

  const { renameNode, mapNodeWriteError, NodeNameConflictError } =
    await import("@/features/content/server");
  let previousName = folder.name;
  try {
    await db.transaction(async (tx) => {
      // Re-assert destination + ownership in-tx against a fresh read (the
      // pre-tx assert races a concurrent move out of the destination).
      const lockedFolder = await tx.query.node.findFirst({
        columns: {
          id: true,
          name: true,
          parentId: true,
          nodeType: true,
          spaceType: true,
          dataRoomId: true,
          uploadedByViewerId: true,
        },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.id, folder.id),
              eq(t.organizationId, opts.organizationId),
              eq(t.status, "active"),
            ),
        },
      });
      if (!lockedFolder || lockedFolder.nodeType !== "FOLDER") {
        throw new ViewerFolderNotFoundError();
      }
      previousName = lockedFolder.name;
      await assertFolderInDestination({
        organizationId: opts.organizationId,
        folder: {
          id: lockedFolder.id,
          name: lockedFolder.name,
          parentId: lockedFolder.parentId ?? null,
          nodeType: lockedFolder.nodeType,
          spaceType: lockedFolder.spaceType,
          dataRoomId: lockedFolder.dataRoomId ?? null,
          uploadedByViewerId: lockedFolder.uploadedByViewerId ?? null,
        },
        destinationFolderId: opts.destinationFolderId,
        dataRoomId: opts.dataRoomId,
        viewerId: opts.viewerId,
        requireOwned: true,
        client: tx,
      });
      await renameNode(tx, {
        nodeId: folder.id,
        name: trimmed,
        actorId: opts.actorUserId ?? undefined,
      });
    });
  } catch (e) {
    if (e instanceof NodeNameConflictError) {
      throw new ViewerFolderConflictError(trimmed);
    }
    const kind = mapNodeWriteError(e);
    if (kind === "conflict") {
      throw new ViewerFolderConflictError(trimmed);
    }
    throw e;
  }
  return { id: folder.id, name: trimmed, previousName };
}

/** Soft-trash if empty. No cascade on the public collect surface. */
export async function trashViewerFolderRow(opts: {
  organizationId: string;
  viewerId: string;
  actorUserId: string | null;
  folderId: string;
  destinationFolderId: string | null;
  dataRoomId: string | null;
}): Promise<{ id: string; name: string }> {
  const folder = await loadActiveFolder(opts.organizationId, opts.folderId);
  if (!folder) throw new ViewerFolderNotFoundError();
  await assertFolderInDestination({
    organizationId: opts.organizationId,
    folder,
    destinationFolderId: opts.destinationFolderId,
    dataRoomId: opts.dataRoomId,
    viewerId: opts.viewerId,
    requireOwned: true,
  });

  const { trashNode, lockNodeParents } =
    await import("@/features/content/server");
  const result = await db.transaction(async (tx) => {
    // Canonical order (advisory parent -> row), matching rename/move:
    // taking the row first deadlocks against their parent advisory lock.
    const scopedFolder = await tx.query.node.findFirst({
      columns: {
        parentId: true,
        spaceType: true,
        dataRoomId: true,
        ownerId: true,
      },
      where: { id: folder.id },
    });
    if (scopedFolder) {
      const scope =
        scopedFolder.spaceType === "DATAROOM"
          ? {
              spaceType: "DATAROOM" as const,
              dataRoomId: scopedFolder.dataRoomId as string,
              organizationId: opts.organizationId,
            }
          : scopedFolder.spaceType === "PERSONAL"
            ? {
                spaceType: "PERSONAL" as const,
                organizationId: opts.organizationId,
                ownerId: scopedFolder.ownerId as string,
              }
            : {
                spaceType: "LIBRARY" as const,
                organizationId: opts.organizationId,
              };
      await lockNodeParents(tx, scope, [scopedFolder.parentId ?? null]);
    }
    // FOR UPDATE serializes against child inserts (FK KEY SHARE conflicts).
    await tx
      .select({ id: node.id })
      .from(node)
      .where(eq(node.id, folder.id))
      .for("update");
    // Re-assert destination authority against the locked row: the folder
    // may have been moved out of the destination since the pre-tx check.
    const lockedFolder = await tx.query.node.findFirst({
      columns: {
        id: true,
        name: true,
        parentId: true,
        nodeType: true,
        spaceType: true,
        dataRoomId: true,
        uploadedByViewerId: true,
      },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, folder.id),
            eq(t.organizationId, opts.organizationId),
            eq(t.status, "active"),
          ),
      },
    });
    if (!lockedFolder || lockedFolder.nodeType !== "FOLDER") {
      throw new ViewerFolderNotFoundError();
    }
    // Parent moved between the advisory snapshot and the row lock: our
    // advisory covers the old parent, trashNode would take the new one
    // after the row — the exact inversion moveNode deadlocks against.
    if (
      scopedFolder &&
      (lockedFolder.parentId ?? null) !== (scopedFolder.parentId ?? null)
    ) {
      throw new ApiError({
        code: "conflict",
        message: "Folder changed concurrently; please retry",
      });
    }
    await assertFolderInDestination({
      organizationId: opts.organizationId,
      folder: {
        id: lockedFolder.id,
        name: lockedFolder.name,
        parentId: lockedFolder.parentId ?? null,
        nodeType: lockedFolder.nodeType,
        spaceType: lockedFolder.spaceType,
        dataRoomId: lockedFolder.dataRoomId ?? null,
        uploadedByViewerId: lockedFolder.uploadedByViewerId ?? null,
      },
      destinationFolderId: opts.destinationFolderId,
      dataRoomId: opts.dataRoomId,
      viewerId: opts.viewerId,
      requireOwned: true,
      client: tx,
    });
    const child = await tx.query.node.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.parentId, folder.id),
            eq(t.organizationId, opts.organizationId),
            eq(t.status, "active"),
          ),
      },
    });
    if (child) return false;
    await trashNode(tx, {
      nodeId: folder.id,
      actorId: opts.actorUserId ?? undefined,
    });
    return true;
  });
  if (!result) throw new ViewerFolderNotEmptyError();
  return { id: folder.id, name: folder.name };
}
