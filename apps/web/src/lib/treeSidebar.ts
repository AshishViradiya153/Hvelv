const COLLAPSED_WIDTH = "2.5rem";

export function getTreeSidebarPanelSizes(params: {
  isCollapsed: boolean;
  expanded: { defaultSize: number; minSize: number; maxSize: number };
}) {
  if (params.isCollapsed) {
    return {
      defaultSize: COLLAPSED_WIDTH,
      minSize: COLLAPSED_WIDTH,
      maxSize: COLLAPSED_WIDTH,
    } as const;
  }

  return params.expanded;
}

export function orgDocsTreeCollapsedKey(
  organizationSlug: string,
  space: "library" | "personal" = "library",
) {
  return `org_${organizationSlug}_${space}_docs_tree_collapsed`;
}

export function treeCollapsedKey(params: {
  organizationSlug: string;
  dataroomId: string;
}) {
  return `org_${params.organizationSlug}_dataroom_${params.dataroomId}_tree_collapsed`;
}
