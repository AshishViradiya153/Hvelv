import "server-only";

import { eq, type DbOrTx } from "@hvelv/db";

import { assertFolderUploadAllowed } from "@/features/billing/server";
import {
  ensurePersonalFolder,
  expandFolderPrefixes,
  findFoldersByPath,
  getOrCreateFolderFromPath,
  getOrCreateRoomFolder,
} from "@/features/folders/server";
import { ApiError } from "@/lib/api/errors";
import { andAll } from "@/lib/db/sqlPredicates";
import { defined } from "@/lib/defined";
import { normalizeFolderPath } from "@/lib/utils/upload/paths";

export type ResolvedDocumentFolders = {
  folderId: string | null;
  roomFolderId: string | null;
  roomFolderName: string | null;
  roomFoldersCreated: Array<{
    roomFolderId: string;
    parentRoomFolderId: string | null;
    name: string;
  }>;
};

export async function resolveDocumentFolders(input: {
  tx: DbOrTx;
  organizationId: string;
  actorUserId: string;
  dataRoomId: string | null;
  roomTargetFolderId?: string | null | undefined;
  relativePath?: string | null | undefined;
  uploadedByViewerId?: string | null | undefined;
  tagIds?: string[] | undefined;
  destinationFolderId?: string | null | undefined;
  resolvedFolderIds?:
    | {
        folderId: string | null;
        roomFolderId: string | null;
        roomFolderName?: string | null | undefined;
      }
    | null
    | undefined;
  personalOwnerId?: string | null | undefined;
  libraryVisible?: boolean | undefined;
  isRoomRootUpload?: boolean | undefined;
}): Promise<ResolvedDocumentFolders> {
  const {
    tx,
    organizationId,
    actorUserId,
    dataRoomId,
    roomTargetFolderId,
    relativePath,
    uploadedByViewerId,
    tagIds,
    destinationFolderId,
    resolvedFolderIds,
    personalOwnerId,
    libraryVisible,
    isRoomRootUpload,
  } = input;
  let folderId: string | null = null;
  let roomFolderId: string | null = null;
  let roomFolderName: string | null = null;
  let roomFoldersCreated: ResolvedDocumentFolders["roomFoldersCreated"] = [];

  if (resolvedFolderIds) {
    folderId = resolvedFolderIds.folderId;
    roomFolderId = resolvedFolderIds.roomFolderId;
    roomFolderName = resolvedFolderIds.roomFolderName ?? null;
  } else if (dataRoomId) {
    if (roomTargetFolderId !== undefined) {
      if (roomTargetFolderId === null) {
        roomFolderId = null;
      } else {
        const dataRoomFolder = await tx.query.node.findFirst({
          columns: { id: true, name: true },
          where: {
            RAW: (t) =>
              andAll(
                eq(t.id, roomTargetFolderId),
                eq(t.dataRoomId, dataRoomId),
                eq(t.spaceType, "DATAROOM"),
                eq(t.nodeType, "FOLDER"),
                eq(t.status, "active"),
              ),
          },
        });
        if (!dataRoomFolder) {
          throw new ApiError({
            code: "not_found",
            message: "Data room folder not found",
          });
        }
        roomFolderId = dataRoomFolder.id;
        roomFolderName = dataRoomFolder.name;
      }
      folderId = null;
    } else {
      const hasNestedPath = Boolean(
        relativePath?.trim() && normalizeFolderPath(relativePath),
      );
      if (!hasNestedPath) {
        roomFolderId = destinationFolderId ?? null;
        roomFoldersCreated = [];
        folderId = null;
      } else {
        const dataroomFolderFromPath = await getOrCreateRoomFolder(
          dataRoomId,
          actorUserId,
          relativePath,
          uploadedByViewerId,
          tagIds,
          organizationId,
          destinationFolderId,
          tx,
        );
        roomFolderId = dataroomFolderFromPath.folderId;
        roomFoldersCreated = dataroomFolderFromPath.createdFolders;
        if (libraryVisible && isRoomRootUpload && relativePath) {
          folderId = await getOrCreateFolderFromPath(
            organizationId,
            actorUserId,
            relativePath,
            uploadedByViewerId,
            tagIds,
            null,
            tx,
          );
        } else {
          folderId = null;
        }
      }
    }
  } else {
    const hasNestedPath = Boolean(
      relativePath?.trim() && normalizeFolderPath(relativePath),
    );
    if (hasNestedPath && relativePath) {
      const paths = expandFolderPrefixes([relativePath]);
      const existing = await findFoldersByPath(
        tx,
        personalOwnerId
          ? {
              kind: "personal",
              organizationId,
              ownerId: personalOwnerId,
            }
          : { kind: "library", organizationId },
        destinationFolderId ?? null,
        "active",
        paths,
      );
      await assertFolderUploadAllowed(
        organizationId,
        Math.max(0, paths.length - existing.size),
      );
    }
    if (!hasNestedPath) {
      folderId = destinationFolderId ?? null;
    } else {
      folderId = personalOwnerId
        ? await ensurePersonalFolder(
            organizationId,
            personalOwnerId,
            relativePath,
            uploadedByViewerId,
            tagIds,
            destinationFolderId,
            tx,
          )
        : await getOrCreateFolderFromPath(
            organizationId,
            actorUserId,
            relativePath,
            uploadedByViewerId,
            tagIds,
            destinationFolderId,
            tx,
          );
    }
  }

  if (personalOwnerId && folderId) {
    const ownedFolder = await tx.query.node.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, defined(folderId)),
            eq(t.organizationId, organizationId),
            eq(t.spaceType, "PERSONAL"),
            eq(t.ownerId, personalOwnerId),
            eq(t.nodeType, "FOLDER"),
            eq(t.status, "active"),
          ),
      },
    });
    if (!ownedFolder) {
      throw new ApiError({ code: "not_found", message: "Folder not found" });
    }
  }

  return { folderId, roomFolderId, roomFolderName, roomFoldersCreated };
}
