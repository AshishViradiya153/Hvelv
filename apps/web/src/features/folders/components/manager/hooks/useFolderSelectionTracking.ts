"use client";

import { useCallback, useRef } from "react";

import {
  folderToSelectedFolder,
  treeFolderToSelected,
} from "../table/foldersTableHelpers";
import { isTreeFolder, type FolderTarget } from "./useFolderDialogs";

/** Selected-folder mapping plus the parent ids the next mutation refresh needs. */
export function useFolderSelectionTracking() {
  const lastFolderParentIdsRef = useRef<string[]>([]);
  const lastMoveTargetFolderIdRef = useRef<string | null>(null);

  const toSelected = useCallback((folder: FolderTarget) => {
    if (isTreeFolder(folder)) {
      return treeFolderToSelected(folder);
    }
    return folderToSelectedFolder(folder);
  }, []);

  const rememberFolderParents = useCallback((folders: FolderTarget[]) => {
    const parentIds = new Set<string>();
    for (const folder of folders) {
      if (isTreeFolder(folder) && folder.parentId) {
        parentIds.add(folder.parentId);
      }
    }
    lastFolderParentIdsRef.current = [...parentIds];
  }, []);

  const recordMoveTargetFolderId = useCallback((folderId: string | null) => {
    lastMoveTargetFolderIdRef.current = folderId;
  }, []);

  const consumeMutationFolderIds = useCallback((): string[] | undefined => {
    const folderIds = new Set<string>();

    for (const parentId of lastFolderParentIdsRef.current) {
      folderIds.add(parentId);
    }
    lastFolderParentIdsRef.current = [];

    if (lastMoveTargetFolderIdRef.current) {
      folderIds.add(lastMoveTargetFolderIdRef.current);
      lastMoveTargetFolderIdRef.current = null;
    }

    return folderIds.size > 0 ? [...folderIds] : undefined;
  }, []);

  return {
    toSelected,
    rememberFolderParents,
    recordMoveTargetFolderId,
    consumeMutationFolderIds,
  };
}
