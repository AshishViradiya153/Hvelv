"use client";

import {
  useCallback,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";

import type { TreeFolder } from "@/features/content/server";
import {
  needsTreeChildFetch,
  type FolderNode,
} from "@/features/datarooms/shared/utils/dataroomTreeState.ts";
import { toTabLabel, useTabActionsOptional } from "@/features/organization";
import type { ContentFilter } from "@/lib/constants";
import {
  deletedRootUrl,
  folderHrefWithParams,
  roomUrlBySlug,
} from "@/lib/utils";
import { getOrgDocsRootUrl } from "@/lib/utils/routes/orgDocumentsRoutes";

type RoomTreeNavigationOptions = {
  isViewerMode: boolean;
  organizationSlug?: string | undefined;
  dataroomId?: string | undefined;
  organizationContentFilter?: ContentFilter | undefined;
  deletedView?: boolean | undefined;
  lazyTree?: boolean | undefined;
  onFolderClick?: ((folderId: string | null) => void) | undefined;
  onExpandedFoldersChange?: ((expandedFolderIds: string[]) => void) | undefined;
  nodesRef: RefObject<Map<string, FolderNode>>;
  setNodes: Dispatch<SetStateAction<Map<string, FolderNode>>>;
  fetchChildrenRef: RefObject<
    ((folderId: string) => Promise<TreeFolder[]>) | undefined
  >;
  loadFolderChildren: (
    folderId: string,
    options?: { showLoadingSpinner?: boolean | undefined },
  ) => void;
  runLazyChildrenRequest: (folderId: string) => void;
};

export function useRoomTreeNavigation({
  isViewerMode,
  organizationSlug,
  dataroomId,
  organizationContentFilter,
  deletedView = false,
  lazyTree = false,
  onFolderClick,
  onExpandedFoldersChange,
  nodesRef,
  setNodes,
  fetchChildrenRef,
  loadFolderChildren,
  runLazyChildrenRequest,
}: RoomTreeNavigationOptions) {
  const isOrgDocumentsTree = organizationContentFilter != null;
  const router = useRouter();
  const searchParams = useSearchParams();
  const openTab = useTabActionsOptional()?.openTab;

  const setFolderExpanded = useCallback(
    (folderId: string, nextExpanded: boolean) => {
      const node = nodesRef.current.get(folderId);
      if (!node) {
        return;
      }

      const isExpanded = node.isExpanded ?? false;
      if (isExpanded === nextExpanded) {
        return;
      }
      const shouldLoadChildren = nextExpanded && needsTreeChildFetch(node);
      const loadViaLazyFetch =
        shouldLoadChildren && lazyTree && !!fetchChildrenRef.current;

      const next = new Map(nodesRef.current);
      const current = next.get(folderId);
      if (!current) {
        return;
      }
      next.set(folderId, {
        ...current,
        isExpanded: nextExpanded,
        ...(loadViaLazyFetch ? { isLoading: true } : {}),
        ...(isExpanded && !nextExpanded ? { isLoading: false } : {}),
      });
      setNodes(next);

      if (onExpandedFoldersChange) {
        const expanded: string[] = [];
        for (const folderNode of next.values()) {
          if (folderNode.isExpanded) {
            expanded.push(folderNode.id);
          }
        }
        onExpandedFoldersChange(expanded);
      }

      if (shouldLoadChildren) {
        if (loadViaLazyFetch) {
          runLazyChildrenRequest(folderId);
        } else {
          loadFolderChildren(folderId);
        }
      }
    },
    [
      lazyTree,
      loadFolderChildren,
      runLazyChildrenRequest,
      onExpandedFoldersChange,
      nodesRef,
      fetchChildrenRef,
      setNodes,
    ],
  );

  const toggleFolder = useCallback(
    (folderId: string) => {
      const node = nodesRef.current.get(folderId);
      if (!node) {
        return;
      }
      setFolderExpanded(folderId, !(node.isExpanded ?? false));
    },
    [setFolderExpanded, nodesRef],
  );

  /** Expand-only for drag hover-dwell; reads nodesRef at call time so a late timer fire is a no-op. */
  const expandFolder = useCallback(
    (folderId: string) => {
      const node = nodesRef.current.get(folderId);
      if (!node || node.isExpanded || node.isLoading) {
        return;
      }
      if (!node.hasChildren && !node.isLoaded) {
        return;
      }
      setFolderExpanded(folderId, true);
    },
    [setFolderExpanded, nodesRef],
  );

  const navigateToFolder = useCallback(
    (folder: FolderNode) => {
      if (isViewerMode && onFolderClick) {
        onFolderClick(folder.id);
        return;
      }

      if (!organizationSlug) {
        throw new Error("organizationSlug is required for navigation");
      }

      if (isOrgDocumentsTree) {
        if (openTab) {
          openTab({
            organizationSlug,
            target: {
              kind: "org-folder",
              folderId: folder.id,
              contentFilter: organizationContentFilter,
            },
            label: toTabLabel(folder.name),
          });
          return;
        }
        // Viewer shells render outside the workbench, so fall back to a plain
        // navigation that preserves the current view filters.
        router.push(
          folderHrefWithParams(
            getOrgDocsRootUrl(organizationSlug, organizationContentFilter),
            folder.id,
            searchParams,
          ),
        );
        return;
      }

      if (!dataroomId) {
        throw new Error("dataroomId is required for dataroom tree navigation");
      }

      if (openTab) {
        openTab({
          organizationSlug,
          target: { kind: "dataroom-folder", folderId: folder.id, dataroomId },
          label: toTabLabel(folder.name),
        });
        return;
      }
      router.push(
        folderHrefWithParams(
          deletedView
            ? deletedRootUrl(organizationSlug, dataroomId)
            : roomUrlBySlug(organizationSlug, dataroomId),
          folder.id,
          searchParams,
        ),
      );
    },
    [
      isViewerMode,
      onFolderClick,
      organizationSlug,
      dataroomId,
      isOrgDocumentsTree,
      organizationContentFilter,
      router,
      searchParams,
      deletedView,
      openTab,
    ],
  );

  const navigateToRoot = useCallback(() => {
    if (isViewerMode && onFolderClick) {
      onFolderClick(null);
      return;
    }

    if (!organizationSlug) {
      throw new Error("organizationSlug is required for navigation");
    }

    if (isOrgDocumentsTree) {
      router.push(
        getOrgDocsRootUrl(organizationSlug, organizationContentFilter),
      );
      return;
    }

    if (!dataroomId) {
      throw new Error(
        "dataroomId is required for dataroom tree root navigation",
      );
    }

    router.push(
      folderHrefWithParams(
        deletedView
          ? deletedRootUrl(organizationSlug, dataroomId)
          : roomUrlBySlug(organizationSlug, dataroomId),
        null,
        searchParams,
      ),
    );
  }, [
    isViewerMode,
    onFolderClick,
    organizationSlug,
    dataroomId,
    isOrgDocumentsTree,
    organizationContentFilter,
    router,
    searchParams,
    deletedView,
  ]);

  return {
    toggleFolder,
    expandFolder,
    navigateToFolder,
    navigateToRoot,
  };
}
