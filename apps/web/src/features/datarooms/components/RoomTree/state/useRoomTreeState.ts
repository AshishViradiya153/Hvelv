"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { getFolderTreeSession } from "@/features/content";
import type { TreeFolder } from "@/features/content/server";
import type { RoomTreeDocument } from "@/features/datarooms/components/RoomTree/types";
import { compareViewerItem } from "@/features/datarooms/shared/ordering/manualSort.ts";
import {
  createFolderNode,
  sortNodesByPosition,
  type FolderNode,
} from "@/features/datarooms/shared/utils/dataroomTreeState.ts";
import type { ContentFilter } from "@/lib/constants";

type RoomTreeStateOptions = {
  organizationSlug?: string | undefined;
  dataroomId?: string | undefined;
  organizationContentFilter?: ContentFilter | undefined;
  isOrgDocumentsTree: boolean;
  initialFolders: TreeFolder[];
  allFolders?: TreeFolder[] | undefined;
  lazyTree?: boolean | undefined;
  fetchChildren?: ((folderId: string) => Promise<TreeFolder[]>) | undefined;
  documentsByFolder?: Record<string, RoomTreeDocument[]> | undefined;
  deletedView?: boolean | undefined;
  tagIds?: string[] | undefined;
};

export function useRoomTreeState({
  organizationSlug,
  dataroomId,
  organizationContentFilter,
  isOrgDocumentsTree,
  initialFolders,
  lazyTree = false,
  fetchChildren,
  documentsByFolder,
  deletedView = false,
  tagIds,
}: RoomTreeStateOptions) {
  // Session/expansion must NOT key on tagIds - tags only refresh badges.
  const tagIdsKey = (tagIds ?? []).filter(Boolean).join(",") || "-";

  const treeSessionScopeKey = lazyTree
    ? isOrgDocumentsTree
      ? `org:${organizationSlug}:${organizationContentFilter}`
      : `dr:${organizationSlug}:${dataroomId}:${deletedView ? "deleted" : "active"}`
    : null;
  const treeSession = treeSessionScopeKey
    ? getFolderTreeSession(treeSessionScopeKey)
    : null;
  const lazyChildrenCache = treeSession?.lazyChildrenCache;

  const fetchChildrenRef = useRef(fetchChildren);
  useEffect(() => {
    fetchChildrenRef.current = fetchChildren;
  }, [fetchChildren]);

  const initializeNodes = useCallback(
    (folders: TreeFolder[]): Map<string, FolderNode> => {
      const map = new Map<string, FolderNode>();
      for (const f of folders) {
        map.set(f.id, createFolderNode(f));
      }
      return map;
    },
    [],
  );

  const [nodes, setNodes] = useState<Map<string, FolderNode>>(() => {
    if (treeSession && treeSession.nodes.size > 0) {
      return new Map(treeSession.nodes);
    }
    return initializeNodes(initialFolders);
  });
  const nodesRef = useRef(nodes);
  useEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);

  useEffect(() => {
    if (treeSession) {
      treeSession.nodes = nodes;
    }
  }, [nodes, treeSession]);

  const commitTreeMutation = useCallback(
    (mutator: (map: Map<string, FolderNode>) => boolean) => {
      const prev = nodesRef.current;
      const draft = new Map(prev);
      if (!mutator(draft)) {
        return;
      }
      nodesRef.current = draft;
      setNodes(draft);
    },
    [],
  );

  const sortFolderNodes = useCallback(
    (a: FolderNode, b: FolderNode) => {
      if (documentsByFolder) {
        return compareViewerItem(a, b);
      }
      return sortNodesByPosition(a, b);
    },
    [documentsByFolder],
  );

  const rootFolders = useMemo(() => {
    return Array.from(nodes.values())
      .filter((node) => !node.parentId)
      .toSorted(sortFolderNodes);
  }, [nodes, sortFolderNodes]);

  const buildTreeFromAllFolders = useCallback(
    (folders: TreeFolder[]): Map<string, FolderNode> => {
      const map = new Map<string, FolderNode>();

      folders.forEach((folder) => {
        map.set(folder.id, createFolderNode(folder));
      });

      folders.forEach((folder) => {
        const node = map.get(folder.id);
        if (!node || !folder.parentId) {
          return;
        }

        const parent = map.get(folder.parentId);
        if (parent) {
          if (!parent.children) {
            parent.children = [];
          }
          parent.children.push(node);
        }
      });

      map.forEach((node) => {
        if (node.children) {
          node.children = node.children.toSorted(sortFolderNodes);
          node.isLoaded = true;
        }
      });

      return map;
    },
    [sortFolderNodes],
  );

  const getExpandedFolders = useCallback((): string[] => {
    const expanded: string[] = [];
    nodes.forEach((node) => {
      if (node.isExpanded) {
        expanded.push(node.id);
      }
    });
    return expanded;
  }, [nodes]);

  const getParentFolderId = useCallback((folderId: string): string | null => {
    return nodesRef.current.get(folderId)?.parentId ?? null;
  }, []);

  return {
    nodes,
    setNodes,
    nodesRef,
    lazyChildrenCache,
    fetchChildrenRef,
    commitTreeMutation,
    rootFolders,
    buildTreeFromAllFolders,
    getExpandedFolders,
    getParentFolderId,
    tagIdsKey,
  };
}
