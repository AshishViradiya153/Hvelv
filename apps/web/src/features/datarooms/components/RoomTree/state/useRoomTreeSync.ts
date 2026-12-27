"use client";

import { useEffect, useState, type Dispatch, type SetStateAction } from "react";

import type { TreeFolder } from "@/features/content/server";
import {
  createFolderNode,
  folderTreeRowNeedsCommit,
  mergeInitialFolderRow,
  patchFolderNodeInMap,
  pruneMissingLazyRootFolders,
  type FolderNode,
} from "@/features/datarooms/shared/utils/dataroomTreeState.ts";

type RoomTreeSyncOptions = {
  lazyTree?: boolean | undefined;
  initialFolders: TreeFolder[];
  allFolders?: TreeFolder[] | undefined;
  expandedFolderIds?: string[] | undefined;
  lazyChildrenCache: Map<string, TreeFolder[]> | undefined;
  nodes: Map<string, FolderNode>;
  setNodes: Dispatch<SetStateAction<Map<string, FolderNode>>>;
  commitTreeMutation: (
    mutator: (map: Map<string, FolderNode>) => boolean,
  ) => void;
  buildTreeFromAllFolders: (folders: TreeFolder[]) => Map<string, FolderNode>;
};

/** Content identity for a folder payload: reference comparison loops on fresh equal arrays. */
function folderArrayKey(folders: TreeFolder[] | undefined): string {
  if (!folders || folders.length === 0) return "";
  return folders
    .map(
      (f) =>
        `${f.id}\u0001${f.name}\u0001${f.parentId ?? ""}\u0001${f.position ?? ""}\u0001${f.hasChildren ? 1 : 0}\u0001${f.documentsCount}`,
    )
    .join("\u0002");
}

export function useRoomTreeSync({
  lazyTree = false,
  initialFolders,
  allFolders,
  expandedFolderIds,
  lazyChildrenCache,
  nodes,
  setNodes,
  commitTreeMutation,
  buildTreeFromAllFolders,
}: RoomTreeSyncOptions) {
  useEffect(() => {
    if (!expandedFolderIds) {
      return;
    }
    const expandedSet = new Set(expandedFolderIds);
    commitTreeMutation((map) => {
      let hasChanges = false;
      for (const [id, node] of map) {
        const shouldBeExpanded = expandedSet.has(id);
        if (node.isExpanded === shouldBeExpanded) {
          continue;
        }
        patchFolderNodeInMap(map, id, {
          ...node,
          isExpanded: shouldBeExpanded,
        });
        hasChanges = true;
      }
      return hasChanges;
    });
  }, [expandedFolderIds, commitTreeMutation]);

  const initialFoldersKey = folderArrayKey(initialFolders);
  const allFoldersKey = folderArrayKey(allFolders);

  const [prevFolderSync, setPrevFolderSync] = useState<{
    lazyTree: boolean;
    initialFoldersKey: string;
    allFoldersKey: string;
    lazyChildrenCache: typeof lazyChildrenCache;
  } | null>(null);

  {
    const prev = prevFolderSync;
    const syncDeps = {
      lazyTree,
      initialFoldersKey,
      allFoldersKey,
      lazyChildrenCache,
    };

    const depsChanged =
      !prev ||
      prev.lazyTree !== lazyTree ||
      prev.initialFoldersKey !== initialFoldersKey ||
      prev.allFoldersKey !== allFoldersKey ||
      prev.lazyChildrenCache !== lazyChildrenCache;

    if (depsChanged) {
      if (lazyTree) {
        // Lazy payloads hold roots only; children arrive via fetchChildren.
        if (
          !prev ||
          prev.initialFoldersKey !== initialFoldersKey ||
          prev.lazyTree !== lazyTree
        ) {
          const prevNodes = nodes;
          const updated = new Map(prevNodes);
          let hasChanges = false;

          for (const f of initialFolders) {
            const existing = updated.get(f.id);
            if (existing) {
              const next = mergeInitialFolderRow(existing, f);
              if (folderTreeRowNeedsCommit(existing, next)) {
                hasChanges = true;
              }
              updated.set(f.id, next);
            } else {
              updated.set(f.id, createFolderNode(f));
              hasChanges = true;
            }
          }

          // Root payload is authoritative for root rows. Without this prune, trash/move off root
          // leaves ghosts in local tree state while ContentTable (RQ cache) updates correctly.
          if (pruneMissingLazyRootFolders(updated, initialFolders)) {
            hasChanges = true;
          }

          if (hasChanges) {
            setNodes(updated);
          }
        }
      } else if (allFolders && allFolders.length > 0) {
        if (!prev || prev.allFoldersKey !== allFoldersKey || prev.lazyTree) {
          const treeMap = buildTreeFromAllFolders(allFolders);
          setNodes((prevNodes) => {
            const updated = new Map<string, FolderNode>();

            for (const [id, newNode] of treeMap) {
              const existingNode = prevNodes.get(id);
              updated.set(id, {
                ...newNode,
                isExpanded: existingNode?.isExpanded ?? false,
              });
            }

            return updated;
          });
        }
      } else if (
        !prev ||
        prev.initialFoldersKey !== initialFoldersKey ||
        prev.lazyTree !== lazyTree ||
        prev.allFoldersKey !== allFoldersKey
      ) {
        const prevNodes = nodes;
        const updated = new Map(prevNodes);
        let hasChanges = false;

        for (const f of initialFolders) {
          const existing = updated.get(f.id);
          if (existing) {
            const next = mergeInitialFolderRow(existing, f);
            if (folderTreeRowNeedsCommit(existing, next)) {
              hasChanges = true;
            }
            updated.set(f.id, next);
          } else {
            updated.set(f.id, createFolderNode(f));
            hasChanges = true;
          }
        }

        const initialIds = new Set(initialFolders.map((f) => f.id));
        for (const [id, node] of prevNodes) {
          if (!initialIds.has(id)) {
            updated.delete(id);
            hasChanges = true;
            if (node.parentId) {
              const parent = updated.get(node.parentId);
              if (parent?.children) {
                updated.set(node.parentId, {
                  ...parent,
                  children: parent.children.filter((child) => child.id !== id),
                });
              }
            }
          }
        }

        if (hasChanges) {
          setNodes(updated);
        }
      }

      setPrevFolderSync(syncDeps);
    }
  }
}
