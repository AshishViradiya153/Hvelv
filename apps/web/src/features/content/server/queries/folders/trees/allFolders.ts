import "server-only";

import { cache } from "react";

import { loadAllFolderTree } from "@/features/content/server/queries/folders/trees/allFolderTree";
import { folderDbStatusFromFilter, type ContentFilter } from "@/lib/constants";
import type { FolderTreeNode } from "@/lib/types/folderTree";

export type { FolderTreeNode } from "@/lib/types/folderTree";

interface AllFoldersOptions {
  organizationId: string;
  activeFilter: ContentFilter;
  excludeFolderIds?: string[] | undefined;
  ownerId?: string | undefined;
  ownOnlyUserId?: string | undefined;
}

const _getAllFolders = async (
  params: AllFoldersOptions,
): Promise<FolderTreeNode[]> => {
  return loadAllFolderTree({
    scope: params.ownerId
      ? {
          space: "PERSONAL",
          organizationId: params.organizationId,
          ownerId: params.ownerId,
        }
      : {
          space: "LIBRARY",
          organizationId: params.organizationId,
          ownerId: params.ownOnlyUserId,
        },
    status: folderDbStatusFromFilter(params.activeFilter),
    excludeFolderIds: params.excludeFolderIds,
  });
};

export const getAllFolders = cache(_getAllFolders);
