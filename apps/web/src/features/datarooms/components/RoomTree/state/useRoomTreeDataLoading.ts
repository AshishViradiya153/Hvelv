"use client";

import { useCallback, useEffect, useMemo, useRef, type RefObject } from "react";

import type { TreeFolder } from "@/features/content/server";
import {
  applyLazyChildrenInPlace,
  groupChildrenByParent,
  needsTreeChildFetch,
  patchFolderNodeInMap,
  type FolderNode,
} from "@/features/datarooms/shared/utils/dataroomTreeState.ts";

type RoomTreeDataLoadingOptions = {
  lazyTree?: boolean | undefined;
  allFolders?: TreeFolder[] | undefined;
  fetchChildrenRef: RefObject<
    ((folderId: string) => Promise<TreeFolder[]>) | undefined
  >;
  nodesRef: RefObject<Map<string, FolderNode>>;
  commitTreeMutation: (
    mutator: (map: Map<string, FolderNode>) => boolean,
  ) => void;
  lazyChildrenCache: Map<string, TreeFolder[]> | undefined;
};

export function useRoomTreeDataLoading({
  lazyTree = false,
  allFolders,
  fetchChildrenRef,
  nodesRef,
  commitTreeMutation,
  lazyChildrenCache,
}: RoomTreeDataLoadingOptions) {
  const lazyFetchInFlightRef = useRef<Set<string>>(new Set());
  const pendingRefreshRef = useRef<Set<string>>(new Set());
  const requestGenerationRef = useRef<Map<string, number>>(new Map());
  const runLazyChildrenRef = useRef<(folderId: string) => void>(() => {});

  // One pass over the flat list; every later expansion is a Map lookup
  // instead of re-filtering all folders (O(k*F) across k expansions).
  const childrenByParent = useMemo(
    () => groupChildrenByParent(allFolders),
    [allFolders],
  );

  const applyChildrenFromAllFolders = useCallback(
    (folderId: string) => {
      if (!allFolders) {
        return;
      }

      commitTreeMutation((map) => {
        const node = map.get(folderId);
        if (!node || !needsTreeChildFetch(node)) {
          return false;
        }
        const childFolders = childrenByParent.get(folderId) ?? [];
        return applyLazyChildrenInPlace(map, folderId, childFolders);
      });
    },
    [allFolders, childrenByParent, commitTreeMutation],
  );

  const runLazyChildrenRequest = useCallback(
    (folderId: string) => {
      const fetcherFn = fetchChildrenRef.current;
      if (!fetcherFn) {
        return;
      }
      if (!nodesRef.current.has(folderId)) {
        return;
      }
      if (lazyFetchInFlightRef.current.has(folderId)) {
        return;
      }

      const cachedChildren = lazyChildrenCache?.get(folderId);
      if (cachedChildren) {
        commitTreeMutation((map) =>
          applyLazyChildrenInPlace(map, folderId, cachedChildren),
        );
        return;
      }

      lazyFetchInFlightRef.current.add(folderId);
      const generation = (requestGenerationRef.current.get(folderId) ?? 0) + 1;
      requestGenerationRef.current.set(folderId, generation);

      void (async () => {
        try {
          const childFolders = await fetcherFn(folderId);
          if (requestGenerationRef.current.get(folderId) !== generation) {
            return;
          }
          lazyChildrenCache?.set(folderId, childFolders);
          commitTreeMutation((map) =>
            applyLazyChildrenInPlace(map, folderId, childFolders),
          );
        } catch {
          if (requestGenerationRef.current.get(folderId) !== generation) {
            return;
          }
          commitTreeMutation((map) => {
            const node = map.get(folderId);
            if (!node?.isLoading) {
              return false;
            }
            patchFolderNodeInMap(map, folderId, {
              ...node,
              isLoading: false,
            });
            return true;
          });
        } finally {
          lazyFetchInFlightRef.current.delete(folderId);
          if (pendingRefreshRef.current.delete(folderId)) {
            queueMicrotask(() => runLazyChildrenRef.current(folderId));
          }
        }
      })();
    },
    [commitTreeMutation, lazyChildrenCache, fetchChildrenRef, nodesRef],
  );

  const loadChildrenFromNetwork = useCallback(
    (
      folderId: string,
      options?: { showLoadingSpinner?: boolean | undefined },
    ) => {
      if (!fetchChildrenRef.current) {
        return;
      }

      const showSpinner = options?.showLoadingSpinner ?? true;

      if (showSpinner) {
        commitTreeMutation((map) => {
          const node = map.get(folderId);
          if (!node || !needsTreeChildFetch(node) || node.isLoading) {
            return false;
          }
          patchFolderNodeInMap(map, folderId, { ...node, isLoading: true });
          return true;
        });
      }

      runLazyChildrenRequest(folderId);
    },
    [runLazyChildrenRequest, commitTreeMutation, fetchChildrenRef],
  );

  const loadFolderChildren = useCallback(
    (
      folderId: string,
      options?: { showLoadingSpinner?: boolean | undefined },
    ) => {
      if (lazyTree && fetchChildrenRef.current) {
        loadChildrenFromNetwork(folderId, options);
        return;
      }
      if (allFolders) {
        applyChildrenFromAllFolders(folderId);
      }
    },
    [
      lazyTree,
      allFolders,
      applyChildrenFromAllFolders,
      loadChildrenFromNetwork,
      fetchChildrenRef,
    ],
  );

  const refreshFolderChildren = useCallback(
    (folderId: string) => {
      lazyChildrenCache?.delete(folderId);
      // Invalidate whatever is in flight so its pre-mutation response cannot
      // win, then refetch once the current request settles.
      requestGenerationRef.current.set(
        folderId,
        (requestGenerationRef.current.get(folderId) ?? 0) + 1,
      );
      if (lazyFetchInFlightRef.current.has(folderId)) {
        pendingRefreshRef.current.add(folderId);
        return;
      }
      runLazyChildrenRequest(folderId);
    },
    [lazyChildrenCache, runLazyChildrenRequest],
  );

  useEffect(() => {
    runLazyChildrenRef.current = runLazyChildrenRequest;
  }, [runLazyChildrenRequest]);

  return {
    applyChildrenFromAllFolders,
    runLazyChildrenRequest,
    loadChildrenFromNetwork,
    loadFolderChildren,
    refreshFolderChildren,
  };
}
