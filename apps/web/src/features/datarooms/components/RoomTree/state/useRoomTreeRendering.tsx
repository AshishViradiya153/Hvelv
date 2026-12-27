"use client";

import { useCallback, useMemo, type ReactNode } from "react";

import { Skeleton } from "@hvelv/ui/components/skeleton";
import { cn } from "@hvelv/ui/lib/utils";

import { ExpandRowCell } from "@/components/common/ExpandRowCell";
import type { TreeFolder } from "@/features/content/server";
import { DocumentRow } from "@/features/datarooms/components/RoomTree/rows/DocumentRow";
import { FolderRow } from "@/features/datarooms/components/RoomTree/rows/FolderRow";
import { SectionRow } from "@/features/datarooms/components/RoomTree/rows/SectionRow";
import type {
  RoomTreeDocument,
  RoomTreeSection,
  SortedCombinedEntry,
} from "@/features/datarooms/components/RoomTree/types";
import { groupFoldersBySection } from "@/features/datarooms/shared/ordering/groupBySection.ts";
import {
  comparePositions,
  sortViewerEntries,
} from "@/features/datarooms/shared/ordering/manualSort.ts";
import type { FolderNode } from "@/features/datarooms/shared/utils/dataroomTreeState.ts";

type RoomTreeRenderingOptions = {
  nodes: Map<string, FolderNode>;
  currentFolderId?: string | null | undefined;
  isViewerMode: boolean;
  isCollapsed: boolean;
  isMobile: boolean;
  lazyTree?: boolean | undefined;
  allFolders?: TreeFolder[] | undefined;
  documentsByFolder?: Record<string, RoomTreeDocument[]> | undefined;
  sections?: RoomTreeSection[] | undefined;
  foldersOnly?: boolean | undefined;
  rootFolders: FolderNode[];
  toggleFolder: (folderId: string) => void;
  expandFolder?: ((folderId: string) => void) | undefined;
  navigateToFolder: (folder: FolderNode) => void;
  renderFolderActions?: ((folder: TreeFolder) => ReactNode) | undefined;
  forceRootInactive?: boolean | undefined;
  isLoading?: boolean | undefined;
};

const LOADING_FOLDER: TreeFolder = {
  id: "loading",
  name: "",
  parentId: null,
  position: null,
  hasChildren: true,
  documentsCount: 0,
};

function FolderRowSkeleton({
  depth,
  collapsed,
  actions,
}: {
  depth: number;
  collapsed: boolean;
  actions?: ReactNode | undefined;
}) {
  return (
    <div
      className={cn(
        "group relative flex items-center gap-2 rounded-md px-2 py-1.5",
        collapsed && "size-8 justify-center p-2",
      )}
      style={!collapsed ? { paddingLeft: `${depth * 1.5 + 0.5}rem` } : {}}
      aria-busy="true"
    >
      {!collapsed && (
        <>
          <ExpandRowCell
            isExpanded={false}
            canExpand
            disabled
            onToggle={() => undefined}
          />
          <div className="flex h-4 w-4 shrink-0 items-center justify-center">
            <Skeleton className="h-3.5 w-3.5 rounded" />
          </div>
          <button
            type="button"
            disabled
            className="min-w-0 flex-1 cursor-not-allowed text-left text-sm"
          >
            <Skeleton className="h-4 w-28" />
          </button>
          {actions ? (
            <fieldset disabled className="relative flex shrink-0">
              {actions}
            </fieldset>
          ) : null}
        </>
      )}
      {collapsed ? (
        <>
          <div className="flex h-4 w-4 shrink-0 items-center justify-center">
            <Skeleton className="h-3.5 w-3.5 rounded" />
          </div>
          <button
            type="button"
            disabled
            className="absolute inset-0 cursor-not-allowed"
          />
        </>
      ) : null}
    </div>
  );
}

function sortTreeEntries(
  sections: readonly RoomTreeSection[],
  folders: readonly FolderNode[],
  documents: readonly RoomTreeDocument[],
  viewer: boolean,
): SortedCombinedEntry[] {
  const combinedItems: SortedCombinedEntry[] = [
    ...sections.map((item) => ({ type: "section" as const, item })),
    ...folders.map((item) => ({ type: "folder" as const, item })),
    ...documents.map((item) => ({ type: "document" as const, item })),
  ];

  if (sections.length === 0 && documents.length === 0) {
    return combinedItems;
  }

  if (viewer) {
    return sortViewerEntries(combinedItems);
  }

  return combinedItems.toSorted((a, b) => {
    const aKey = a.item.position ?? null;
    const bKey = b.item.position ?? null;
    const byRank = comparePositions(aKey, bKey);
    if (byRank !== 0) return byRank;
    return a.item.name.localeCompare(b.item.name);
  });
}

export function useRoomTreeRendering({
  nodes,
  currentFolderId,
  isViewerMode,
  isCollapsed,
  isMobile,
  lazyTree = false,
  allFolders,
  documentsByFolder,
  sections,
  foldersOnly = false,
  rootFolders,
  toggleFolder,
  expandFolder,
  navigateToFolder,
  renderFolderActions,
  forceRootInactive = false,
  isLoading = false,
}: RoomTreeRenderingOptions) {
  const showSkeletonRows = useMemo(() => {
    if (isLoading) return true;
    if (lazyTree) return false;
    if (!allFolders) return true;
    return allFolders.length > 0 && rootFolders.length === 0;
  }, [isLoading, lazyTree, allFolders, rootFolders.length]);

  const renderDocumentRow = useCallback(
    (doc: RoomTreeDocument, depth: number) => (
      <DocumentRow
        key={doc.id}
        doc={doc}
        depth={depth}
        isCollapsed={isCollapsed}
        isMobile={isMobile}
      />
    ),
    [isCollapsed, isMobile],
  );

  const sectionsByParent = useMemo(() => {
    const map = new Map<string | null, RoomTreeSection[]>();
    for (const section of sections ?? []) {
      const key = section.parentId ?? null;
      const list = map.get(key);
      if (list) list.push(section);
      else map.set(key, [section]);
    }
    return map;
  }, [sections]);

  const getSortedCombinedItems = useCallback(
    (params: {
      parentId: string | null;
      folders: FolderNode[];
      documents: RoomTreeDocument[];
    }): SortedCombinedEntry[] => {
      return sortTreeEntries(
        sectionsByParent.get(params.parentId) ?? [],
        params.folders,
        params.documents,
        Boolean(documentsByFolder) || Boolean(sections?.length),
      );
    },
    [documentsByFolder, sections, sectionsByParent],
  );

  const renderLevel = useCallback(
    (
      parentId: string | null,
      folders: FolderNode[],
      depth: number,
    ): ReactNode => {
      if (showSkeletonRows) {
        return (
          <div className="space-y-0.5" aria-busy="true">
            {Array.from({ length: 5 }).map((_, index) => (
              <FolderRowSkeleton
                key={`folder-row-skeleton-${index}`}
                depth={index === 2 ? 1 : 0}
                collapsed={isCollapsed}
                actions={
                  renderFolderActions
                    ? renderFolderActions(LOADING_FOLDER)
                    : undefined
                }
              />
            ))}
          </div>
        );
      }

      const renderOneFolder = (
        node: FolderNode,
        folderDepth: number,
      ): ReactNode => {
        const liveNode = nodes.get(node.id) ?? node;
        const isExpanded = liveNode.isExpanded || false;
        const isLoading = liveNode.isLoading || false;
        const isCurrent = currentFolderId === liveNode.id;

        return (
          <div key={liveNode.id}>
            <FolderRow
              node={liveNode}
              flags={{
                expanded: isExpanded,
                loading: isLoading,
                current: isCurrent,
                collapsed: isCollapsed,
                mobile: isMobile,
              }}
              depth={folderDepth}
              onToggle={() => toggleFolder(liveNode.id)}
              onNavigate={() => navigateToFolder(liveNode)}
              renderFolderActions={renderFolderActions}
              onHoverExpand={
                isCollapsed || !expandFolder
                  ? undefined
                  : () => expandFolder(liveNode.id)
              }
            />
            {isExpanded ? (
              <div>
                {renderLevel(
                  liveNode.id,
                  liveNode.children || [],
                  folderDepth + 1,
                )}
              </div>
            ) : null}
          </div>
        );
      };

      if (foldersOnly) {
        const groups = groupFoldersBySection({
          parentId,
          sections: sections ?? [],
          folders,
        });
        return groups.map((group, groupIndex) => {
          const key =
            group.section?.id ??
            `ungrouped-${parentId ?? "root"}-${groupIndex}`;
          const folderDepth = group.section ? depth + 1 : depth;
          return (
            <div key={key}>
              {group.section ? (
                <SectionRow
                  name={group.section.name}
                  depth={depth}
                  collapsed={isCollapsed}
                />
              ) : null}
              {group.folders.map((folder) =>
                renderOneFolder(folder, folderDepth),
              )}
            </div>
          );
        });
      }

      return getSortedCombinedItems({
        parentId,
        folders,
        documents:
          isViewerMode && documentsByFolder
            ? parentId == null
              ? (documentsByFolder["root"] ?? [])
              : (documentsByFolder[parentId] ?? [])
            : [],
      }).map((combinedItem) => {
        if (combinedItem.type === "section") {
          return (
            <SectionRow
              key={combinedItem.item.id}
              name={combinedItem.item.name}
              depth={depth}
              collapsed={isCollapsed}
            />
          );
        }
        if (combinedItem.type === "folder") {
          return renderOneFolder(combinedItem.item, depth);
        }
        return renderDocumentRow(combinedItem.item, depth);
      });
    },
    [
      showSkeletonRows,
      foldersOnly,
      sections,
      nodes,
      currentFolderId,
      isCollapsed,
      isMobile,
      toggleFolder,
      expandFolder,
      navigateToFolder,
      renderFolderActions,
      getSortedCombinedItems,
      isViewerMode,
      documentsByFolder,
      renderDocumentRow,
    ],
  );

  const sortedRootItems = useMemo(() => {
    if (foldersOnly) {
      const groups = groupFoldersBySection({
        parentId: null,
        sections: sections ?? [],
        folders: rootFolders,
      });
      const entries: SortedCombinedEntry[] = [];
      for (const group of groups) {
        if (group.section) {
          entries.push({ type: "section", item: group.section });
        }
        for (const folder of group.folders) {
          entries.push({ type: "folder", item: folder });
        }
      }
      return entries;
    }

    const rootDocs =
      isViewerMode && documentsByFolder?.["root"]
        ? documentsByFolder["root"]
        : [];

    return getSortedCombinedItems({
      parentId: null,
      folders: rootFolders,
      documents: rootDocs,
    });
  }, [
    foldersOnly,
    sections,
    rootFolders,
    getSortedCombinedItems,
    isViewerMode,
    documentsByFolder,
  ]);

  const isLoadingFolders = useMemo(() => {
    if (lazyTree) {
      return false;
    }
    if (!allFolders) {
      return true;
    }
    if (allFolders.length > 0 && rootFolders.length === 0) {
      return true;
    }
    return false;
  }, [lazyTree, allFolders, rootFolders.length]);

  const rootCurrent = forceRootInactive ? false : currentFolderId == null;

  return {
    renderDocumentRow,
    renderLevel,
    sortedRootItems,
    isLoadingFolders,
    rootCurrent,
  };
}
