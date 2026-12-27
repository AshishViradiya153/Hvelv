"use client";

import { useCallback } from "react";

import { useFolderTree } from "./Context";

export interface AddedFolder {
  id: string;
  name: string;
  parentId: string | null;
}

export function useAddFolderToTree() {
  const treeContext = useFolderTree();
  const treeRef = treeContext?.treeRef;

  return useCallback(
    (data?: AddedFolder) => {
      if (data && treeRef?.current) {
        treeRef.current.addFolder({
          id: data.id,
          name: data.name,
          parentId: data.parentId,
          hasChildren: false,
          documentsCount: 0,
        });
      }
    },
    [treeRef],
  );
}
