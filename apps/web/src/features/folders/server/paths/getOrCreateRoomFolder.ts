import "server-only";

import { db, type DbOrTx } from "@hvelv/db";

import { ApiError } from "@/lib/api/errors";
import { defined } from "@/lib/defined";
import { normalizeFolderPath } from "@/lib/utils/upload/paths";

import { createFolderPathsInContext } from "./createFolderPaths";

export type RoomFolder = {
  folderId: string | null;
  createdFolders: Array<{
    roomFolderId: string;
    parentRoomFolderId: string | null;
    name: string;
  }>;
};
export async function getOrCreateRoomFolder(
  dataRoomId: string,
  ownerId: string,
  relativePath: string | null | undefined,
  uploadedByViewerId?: string | null,
  tagIds?: string[] | undefined,
  organizationId?: string,
  baseParentId?: string | null,
  client?: DbOrTx,
): Promise<RoomFolder> {
  const emptyResult: RoomFolder = {
    folderId: null,
    createdFolders: [],
  };
  if (!relativePath?.trim()) return emptyResult;
  const normalized = normalizeFolderPath(relativePath);
  if (!normalized) return emptyResult;
  const run = async (tx: DbOrTx) => {
    // Always verify the room belongs to the claimed org: trusting a
    // mismatched (organizationId, dataRoomId) pair would stamp folders
    // for org A under org B's room.
    const room = await tx.query.dataRoom.findFirst({
      columns: { organizationId: true },
      where: { id: dataRoomId },
    });
    if (!room || (organizationId && room.organizationId !== organizationId)) {
      throw new ApiError({
        code: "not_found",
        message: "Data room not found",
      });
    }
    organizationId = room.organizationId;
    const result = await createFolderPathsInContext(
      tx,
      { kind: "room", dataRoomId, organizationId },
      {
        paths: [normalized],
        ownerId,
        uploadedByViewerId: uploadedByViewerId ?? null,
        tagIds,
        reuseExisting: true,
        baseParentId: baseParentId ?? null,
      },
    );
    if (result.failed.length > 0) {
      const fail =
        result.failed.find((f) => f.path === normalized) ??
        defined(result.failed[0]);
      throw new ApiError({ code: "bad_request", message: fail.error });
    }
    const folderId = result.folderByPath.get(normalized) ?? null;
    const createdFolders = result.created.map((c) => ({
      roomFolderId: c.id,
      parentRoomFolderId: c.parentId,
      name: c.name,
    }));
    return { folderId, createdFolders };
  };
  return client ? run(client) : db.transaction(run);
}
