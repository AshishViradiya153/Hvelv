"use client";

import { useEffect, useRef, type RefObject } from "react";

import type { TreeFolder } from "@/features/content/server";
import {
  applyLazyChildrenInPlace,
  needsTreeChildFetch,
  type FolderNode,
} from "@/features/datarooms/shared/utils/dataroomTreeState.ts";

type RoomTreeExpandOptions = {
  currentFolderId?: string | null | undefined;
  fetchAncestors?: (() => Promise<string[]>) | undefined;
  fetchChildrenRef: RefObject<
    ((folderId: string) => Promise<TreeFolder[]>) | undefined
  >;
  nodesRef: RefObject<Map<string, FolderNode>>;
  nodesReady: boolean;
  commitTreeMutation: (
    mutator: (map: Map<string, FolderNode>) => boolean,
  ) => void;
};

/** Non-lazy trees walk the node map; lazy trees expand the fetched ancestor chain. */
export function useRoomTreeExpandToCurrent({
  currentFolderId,
  fetchAncestors,
  fetchChildrenRef,
  nodesRef,
  nodesReady,
  commitTreeMutation,
}: RoomTreeExpandOptions) {
  const runIdRef = useRef(0);

  useEffect(() => {
    const runId = ++runIdRef.current;
    if (!currentFolderId || !nodesReady) return;

    const alive = () => runIdRef.current === runId;

    const expandInPlace = (ids: string[]) => {
      if (!alive()) return;
      commitTreeMutation((map) => {
        let changed = false;
        for (const id of ids) {
          const node = map.get(id);
          if (node && !node.isExpanded) {
            map.set(id, { ...node, isExpanded: true });
            changed = true;
          }
        }
        return changed;
      });
    };

    const ensureChildren = async (folderId: string): Promise<boolean> => {
      const node = nodesRef.current.get(folderId);
      if (!node) return false;
      if (!needsTreeChildFetch(node)) return true;
      const fetcherFn = fetchChildrenRef.current;
      if (!fetcherFn) return false;
      try {
        const children = await fetcherFn(folderId);
        if (!alive()) return false;
        commitTreeMutation((map) =>
          applyLazyChildrenInPlace(map, folderId, children),
        );
        return true;
      } catch {
        return false;
      }
    };

    void (async () => {
      if (!fetchAncestors) {
        const chain: string[] = [];
        const seen = new Set<string>();
        let current: string | null | undefined = currentFolderId;
        while (current && !seen.has(current)) {
          seen.add(current);
          chain.unshift(current);
          current = nodesRef.current.get(current)?.parentId;
        }
        expandInPlace(chain);
        return;
      }

      let chain: string[];
      try {
        chain = await fetchAncestors();
      } catch {
        return;
      }
      if (!alive()) return;
      if (!chain.includes(currentFolderId)) {
        chain = [...chain, currentFolderId];
      }
      for (const id of chain) {
        if (!alive()) return;
        if (!nodesRef.current.has(id)) return;
        expandInPlace([id]);
        await ensureChildren(id);
      }
    })();

    return () => {
      runIdRef.current += 1;
    };
  }, [
    currentFolderId,
    fetchAncestors,
    fetchChildrenRef,
    nodesRef,
    nodesReady,
    commitTreeMutation,
  ]);
}
