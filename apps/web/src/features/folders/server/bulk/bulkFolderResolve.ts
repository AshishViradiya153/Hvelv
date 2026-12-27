import "server-only";

import { db } from "@hvelv/db";

import { resolveLibraryVisible } from "@/features/documents";
import {
  createFolderPathsInContext,
  type BulkCreatedFolder,
} from "@/features/folders/server/paths/createFolderPaths";
import { normalizeFolderPath } from "@/lib/utils/upload/paths";

import type { BulkPathFailure } from "./bulkFolderPaths";

type BulkFolderMapEntry = {
  libraryFolderId: string | null;
  roomFolderId: string | null;
  roomFolderName: string | null;
};

export type BulkFolderMap = Record<string, BulkFolderMapEntry>;

export type ResolveFolderMapInput = {
  /** Relative leaf folder paths (e.g. "a/b/c") under `destinationFolderId`. */
  paths: string[];
  /** Upload destination anchor (folder node id, null = scope root). */
  destinationFolderId?: string | null | undefined;
  organizationId: string;
  ownerId: string;
  dataRoomId?: string | null | undefined;
  isRoomRootUpload?: boolean | undefined;
  libraryVisibleOverride?: boolean | undefined;
  roomOnlyUploads?: boolean | undefined;
  tagIds?: string[] | undefined;
};

export type FolderMap = {
  folderMap: BulkFolderMap;
  roomCreated: BulkCreatedFolder[];
  libraryCreated: BulkCreatedFolder[];
  /** Every room folder known to this call (existing or created, including
   * intermediate prefixes). Callers use it to refresh the dataroom tree. */
  roomFoldersByPath: BulkCreatedFolder[];
  failed: BulkPathFailure[];
};

/** Where library folders land for a bulk upload; preflight checks must use this same plan. */
export function bulkFolderLibraryPlan(input: {
  dataRoomId?: string | null | undefined;
  isRoomRootUpload?: boolean | undefined;
  libraryVisibleOverride?: boolean | undefined;
  roomOnlyUploads?: boolean | undefined;
  destinationFolderId?: string | null | undefined;
}): { mirrorLibrary: boolean; baseParentId: string | null } {
  return {
    mirrorLibrary:
      !input.dataRoomId ||
      (Boolean(input.isRoomRootUpload) &&
        resolveLibraryVisible(
          input.libraryVisibleOverride,
          input.roomOnlyUploads,
        )),
    baseParentId: input.dataRoomId ? null : (input.destinationFolderId ?? null),
  };
}

/** Race-safe batched get-or-create for a set of upload folder paths. */
export async function resolveFolderMapForUpload(
  input: ResolveFolderMapInput,
): Promise<FolderMap> {
  const normalized = Array.from(
    new Set(
      input.paths.flatMap((path) => {
        const normalizedPath = normalizeFolderPath(path);
        return normalizedPath ? [normalizedPath] : [];
      }),
    ),
  );
  if (normalized.length === 0) {
    return {
      folderMap: {},
      roomCreated: [],
      libraryCreated: [],
      roomFoldersByPath: [],
      failed: [],
    };
  }

  const { mirrorLibrary, baseParentId: libraryBaseParentId } =
    bulkFolderLibraryPlan(input);

  return db.transaction(async (tx) => {
    // Library folder cap is claimed inside createFolderPathsInContext (the only
    // place that knows the real insert set), so no duplicate counting here.
    const roomResult = input.dataRoomId
      ? await createFolderPathsInContext(
          tx,
          {
            kind: "room",
            dataRoomId: input.dataRoomId,
            organizationId: input.organizationId,
          },
          {
            paths: normalized,
            ownerId: input.ownerId,
            tagIds: input.tagIds,
            baseParentId: input.destinationFolderId ?? null,
          },
        )
      : undefined;

    const libraryResult = mirrorLibrary
      ? await createFolderPathsInContext(
          tx,
          {
            kind: "library",
            organizationId: input.organizationId,
          },
          {
            paths: normalized,
            ownerId: input.ownerId,
            tagIds: input.tagIds,
            baseParentId: libraryBaseParentId,
          },
        )
      : undefined;

    if (input.dataRoomId && roomResult && roomResult.created.length > 0) {
      // Same transaction as the folders: see syncNewContentLinkPerms.
      const { syncNewContentLinkPerms } =
        await import("@/features/sharing/server");
      await syncNewContentLinkPerms({
        client: tx,
        dataRoomId: input.dataRoomId,
        folders: roomResult.created.map((folder) => ({
          roomFolderId: folder.id,
          parentRoomFolderId: folder.parentId,
        })),
      });
    }

    // Every requested path gets an entry; unresolvable ones map to null so callers
    // place the doc at the root instead of rejecting. `failed` carries the error.
    const folderMap: BulkFolderMap = {};
    for (const path of normalized) {
      const roomFolder = roomResult?.foldersByPath.get(path);
      folderMap[path] = {
        libraryFolderId: libraryResult?.folderByPath.get(path) ?? null,
        roomFolderId: roomFolder?.id ?? null,
        roomFolderName: roomFolder?.name ?? null,
      };
    }

    return {
      folderMap,
      roomCreated: roomResult?.created ?? [],
      libraryCreated: libraryResult?.created ?? [],
      roomFoldersByPath: roomResult
        ? Array.from(roomResult.foldersByPath.values())
        : [],
      failed: [...(roomResult?.failed ?? []), ...(libraryResult?.failed ?? [])],
    };
  });
}
