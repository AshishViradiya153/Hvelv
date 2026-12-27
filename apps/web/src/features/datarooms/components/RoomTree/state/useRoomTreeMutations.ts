"use client";

import { useCallback } from "react";

import {
  createFolderNode,
  patchFolderNodeInMap,
  sortNodesByPosition,
  type FolderNode,
} from "@/features/datarooms/shared/utils/dataroomTreeState.ts";

type RoomTreeMutationsOptions = {
  commitTreeMutation: (
    mutator: (map: Map<string, FolderNode>) => boolean,
  ) => void;
};

export function useRoomTreeMutations({
  commitTreeMutation,
}: RoomTreeMutationsOptions) {
  const addFolder = useCallback(
    (folder: {
      id: string;
      name: string;
      parentId: string | null;
      position?: string | undefined;
      hasChildren: boolean;
      documentsCount: number;
    }) => {
      commitTreeMutation((map) => {
        if (map.has(folder.id)) {
          return false;
        }

        const newNode = createFolderNode({
          ...folder,
          position: folder.position ?? null,
          hasChildren: folder.hasChildren,
          documentsCount: folder.documentsCount,
        });

        map.set(folder.id, newNode);

        if (folder.parentId) {
          const parent = map.get(folder.parentId);
          if (
            parent &&
            !parent.children?.some((child) => child.id === folder.id)
          ) {
            patchFolderNodeInMap(map, folder.parentId, {
              ...parent,
              children: [...(parent.children || []), newNode].toSorted(
                sortNodesByPosition,
              ),
              hasChildren: true,
            });
          }
        }

        return true;
      });
    },
    [commitTreeMutation],
  );

  const addFolders = useCallback(
    (
      folders: Array<{
        id: string;
        name: string;
        parentId: string | null;
        position?: string | undefined;
        hasChildren?: boolean | undefined;
        documentsCount?: number | undefined;
      }>,
    ) => {
      commitTreeMutation((map) => {
        const foldersToAdd: FolderNode[] = [];

        for (const folder of folders) {
          if (map.has(folder.id)) {
            continue;
          }
          const newNode = createFolderNode({
            ...folder,
            position: folder.position ?? null,
            hasChildren: folder.hasChildren ?? false,
            documentsCount: folder.documentsCount ?? 0,
          });
          map.set(folder.id, newNode);
          foldersToAdd.push(newNode);
        }

        if (foldersToAdd.length === 0) {
          return false;
        }

        // Group by parent; sort each parent once.
        const byParent = new Map<string, FolderNode[]>();
        for (const folder of foldersToAdd) {
          if (!folder.parentId || !map.has(folder.parentId)) continue;
          const siblings = byParent.get(folder.parentId) ?? [];
          siblings.push(folder);
          byParent.set(folder.parentId, siblings);
        }

        for (const [parentId, children] of byParent) {
          const parent = map.get(parentId);
          if (!parent) continue;
          const existing = parent.children ?? [];
          const known = new Set(existing.map((child) => child.id));
          const next = [
            ...existing,
            ...children.filter((child) => !known.has(child.id)),
          ].toSorted(sortNodesByPosition);
          patchFolderNodeInMap(map, parentId, {
            ...parent,
            children: next,
            hasChildren: true,
          });
        }

        return true;
      });
    },
    [commitTreeMutation],
  );

  return {
    addFolder,
    addFolders,
  };
}
