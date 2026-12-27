import type { RefObject } from "react";

import type { RoomTreeRef } from "@/features/datarooms/components/RoomTree/types";
import {
  invalidateOrgDocs,
  invalidateOrgFolders,
  invalidateRoomDocs,
  invalidateRoomFolders,
} from "@/lib/query/invalidation";

function folderIdsToRefresh(
  treeRef: RoomTreeRef,
  explicitFolderIds: string[] = [],
): string[] {
  const idsToRefresh = new Set<string>();

  for (const folderId of explicitFolderIds) {
    if (folderId) {
      idsToRefresh.add(folderId);
      // Bulk trash/restore passes affected folder ids; refetching their parents
      // makes nested rows disappear without relying on the open folder.
      const parentId = treeRef.getParentFolderId(folderId);
      if (parentId) {
        idsToRefresh.add(parentId);
      }
    }
  }

  for (const folderId of treeRef.getExpandedFolders()) {
    idsToRefresh.add(folderId);
    const parentId = treeRef.getParentFolderId(folderId);
    if (parentId) {
      idsToRefresh.add(parentId);
    }
  }

  return [...idsToRefresh];
}

function refreshExpandedTree(
  treeRef: RefObject<RoomTreeRef | null> | undefined,
  options?: { folderIds?: string[] | undefined },
) {
  const ref = treeRef?.current;
  if (!ref) return;

  for (const folderId of folderIdsToRefresh(ref, options?.folderIds)) {
    ref.refreshFolderChildren(folderId);
  }
}

interface RefreshFoldersOptions {
  orgSlug: string;
  isDataroom: boolean;
  roomId?: string | undefined;
  treeRef?: RefObject<RoomTreeRef | null> | undefined;
  includeDocuments?: boolean | undefined;
  folderIds?: string[] | undefined;
}

export async function refreshFolders(
  params: RefreshFoldersOptions,
): Promise<void> {
  const {
    orgSlug,
    isDataroom,
    roomId,
    treeRef,
    includeDocuments = false,
    folderIds,
  } = params;

  if (isDataroom && roomId) {
    await Promise.all([
      invalidateRoomFolders(orgSlug, roomId),
      ...(includeDocuments ? [invalidateRoomDocs(orgSlug, roomId)] : []),
    ]);
  } else {
    await Promise.all([
      invalidateOrgFolders(orgSlug),
      ...(includeDocuments ? [invalidateOrgDocs(orgSlug)] : []),
    ]);
  }

  refreshExpandedTree(treeRef, { folderIds });
}
