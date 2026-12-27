"use client";

import type { ReactNode } from "react";

import type { TreeFolder } from "@/features/content/server";
import type { FolderNode } from "@/features/datarooms/shared/utils/dataroomTreeState.ts";
import type { ContentFilter } from "@/lib/constants";

export interface RoomTreeDocument {
  id: string;
  name: string;
  parentId: string | null;
  position?: string | null | undefined;
  createdAt?: Date | string | undefined;
  type?: string | null | undefined;
  contentType?: string | null | undefined;
}

export interface RoomTreeSection {
  id: string;
  name: string;
  parentId: string | null;
  position?: string | null | undefined;
  createdAt?: Date | string | undefined;
}

interface RoomTreeSharedProps {
  organizationSlug?: string | undefined;
  /** Open folder node id (null = scope root). Navigation is id-based. */
  currentFolderId?: string | null | undefined;
  initialFolders: TreeFolder[];
  onFolderClick?: ((folderId: string | null) => void) | undefined;
  allFolders?: TreeFolder[] | undefined;
  lazyTree?: boolean | undefined;
  isLoading?: boolean | undefined;
  fetchChildren?: ((folderId: string) => Promise<TreeFolder[]>) | undefined;
  /** Ancestor chain root → open folder (ids), for lazy-tree expansion. */
  fetchAncestors?: (() => Promise<string[]>) | undefined;
  documentsByFolder?: Record<string, RoomTreeDocument[]> | undefined;
  sections?: RoomTreeSection[] | undefined;
  /** Sections are allowed here too; documents never render. */
  foldersOnly?: boolean | undefined;
  onExpandedFoldersChange?: ((expandedFolderIds: string[]) => void) | undefined;
  expandedFolderIds?: string[] | undefined;
  sidebarStateOverride?: "expanded" | "collapsed" | undefined;
  onSidebarCollapseToggle?: (() => void) | undefined;
  isSidebarCollapsed?: boolean | undefined;
  rootLabel?: string | undefined;
  treeInlineContent?: ReactNode | undefined;
  treeTopContent?: ReactNode | undefined;
  /** Root row would otherwise stay highlighted (Downloads has its own active state). */
  forceRootInactive?: boolean | undefined;
  treeFooter?: ReactNode | undefined;
  renderFolderActions?: ((folder: TreeFolder) => ReactNode) | undefined;
  deletedView?: boolean | undefined;
  tagIds?: string[] | undefined;
}

export type RoomTreeProps = RoomTreeSharedProps &
  (
    | { dataroomId: string; organizationContentFilter?: undefined }
    | { dataroomId?: undefined; organizationContentFilter: ContentFilter }
  );

export interface RoomTreeRef {
  addFolder: (folder: {
    id: string;
    name: string;
    parentId: string | null;
    position?: string | undefined;
    hasChildren: boolean;
    documentsCount: number;
  }) => void;
  addFolders: (
    folders: Array<{
      id: string;
      name: string;
      parentId: string | null;
      position?: string | undefined;
      hasChildren?: boolean | undefined;
      documentsCount?: number | undefined;
    }>,
  ) => void;
  getExpandedFolders: () => string[];
  getParentFolderId: (folderId: string) => string | null;
  refreshFolderChildren: (folderId: string) => void;
}

export type SortedCombinedEntry =
  | { type: "section"; item: RoomTreeSection }
  | { type: "folder"; item: FolderNode }
  | { type: "document"; item: RoomTreeDocument };
