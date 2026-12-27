import "server-only";

import { treeBadgeTagIds } from "@/features/content/server/queries/tags/treeTagContract";

import { getFolderTreeChildren, getFolderTreeRoot } from "./folderTree";

export type { TreeFolder, TreeRoot } from "./folderTree";

export async function getTreeRoot(params: {
  dataroomId: string;
  folderStatus?: import("@/lib/constants").FolderDbStatus | undefined;
  tagIds?: string[] | undefined;
  excludeFolderIds?: string[] | undefined;
}) {
  return getFolderTreeRoot({
    scope: { space: "DATAROOM", dataRoomId: params.dataroomId },
    folderStatus: params.folderStatus,
    tagIds: treeBadgeTagIds(params.tagIds),
    excludeFolderIds: params.excludeFolderIds,
  });
}

export async function getFolderChildren(params: {
  dataroomId: string;
  parentId: string | null;
  folderStatus?: import("@/lib/constants").FolderDbStatus | undefined;
  tagIds?: string[] | undefined;
  excludeFolderIds?: string[] | undefined;
}) {
  return getFolderTreeChildren({
    scope: { space: "DATAROOM", dataRoomId: params.dataroomId },
    parentId: params.parentId,
    folderStatus: params.folderStatus,
    tagIds: treeBadgeTagIds(params.tagIds),
    excludeFolderIds: params.excludeFolderIds,
  });
}
