import type { TreeFolder } from "@/features/content/server";

/** The server's row plus the tree's own four flags. */
export interface FolderTreeNode extends TreeFolder {
  children?: FolderTreeNode[] | undefined;
  isLoading?: boolean | undefined;
  isExpanded?: boolean | undefined;
  isLoaded?: boolean | undefined;
}
