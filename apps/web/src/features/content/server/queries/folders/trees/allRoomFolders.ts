import "server-only";

import { cache } from "react";

import { loadAllFolderTree } from "@/features/content/server/queries/folders/trees/allFolderTree";
import { getRoom } from "@/features/content/server/queries/rooms/room";

import type { FolderTreeNode } from "./allFolders";

interface AllRoomFoldersOptions {
  dataroomId: string;
  organizationId: string;
  excludeFolderIds?: string[] | undefined;
}

const _getAllRoomFolders = async (
  params: AllRoomFoldersOptions,
): Promise<FolderTreeNode[]> => {
  const room = await getRoom(params.dataroomId, params.organizationId);
  if (!room) {
    return [];
  }
  return loadAllFolderTree({
    scope: { space: "DATAROOM", dataRoomId: params.dataroomId },
    status: "active",
    excludeFolderIds: params.excludeFolderIds,
  });
};

export const getAllRoomFolders = cache(_getAllRoomFolders);
