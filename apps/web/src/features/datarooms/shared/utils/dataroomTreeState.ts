import type { FolderTreeNode as FolderNode } from "@/features/content";
import type { TreeFolder } from "@/features/content/server";
import { comparePositions } from "@/features/datarooms/shared/ordering/manualSort.ts";
import { defined } from "@/lib/defined";

export type { FolderTreeNode as FolderNode } from "@/features/content";
/** One pass over the flat folder list, preserving server order inside each
 *  parent so lazy expansion renders siblings exactly as the tree list does. */
export function groupChildrenByParent(
  folders: readonly TreeFolder[] | undefined,
): Map<string, TreeFolder[]> {
  const byParent = new Map<string, TreeFolder[]>();
  for (const folder of folders ?? []) {
    if (!folder.parentId) continue;
    const siblings = byParent.get(folder.parentId);
    if (siblings) siblings.push(folder);
    else byParent.set(folder.parentId, [folder]);
  }
  return byParent;
}
/** Byte order (COLLATE "C"), not locale order, to match the server. */
function compareByteOrder(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
/** Sibling order: position ASC, then newest first, then name. */
export function sortNodesByPosition(a: FolderNode, b: FolderNode): number {
  const byRank = comparePositions(a.position, b.position);
  if (byRank !== 0) return byRank;
  if (a.createdAt != null && b.createdAt != null) {
    const aTime = new Date(a.createdAt).getTime();
    const bTime = new Date(b.createdAt).getTime();
    if (aTime !== bTime) return bTime - aTime;
    return compareByteOrder(a.id, b.id);
  }
  return compareByteOrder(a.name, b.name) || compareByteOrder(a.id, b.id);
}
export function needsTreeChildFetch(node: FolderNode): boolean {
  if (!node.hasChildren) {
    return false;
  }
  if (!node.isLoaded) {
    return true;
  }
  return !node.children?.length;
}
export function createFolderNode(
  folder: TreeFolder,
  overrides?: Partial<FolderNode>,
): FolderNode {
  return {
    ...folder,
    children: [],
    isLoading: false,
    isExpanded: false,
    isLoaded: false,
    ...overrides,
  };
}
export function mergeInitialFolderRow(
  existing: FolderNode,
  f: TreeFolder,
): FolderNode {
  const hasExistingChildren = Boolean(existing.children?.length);
  return {
    ...existing,
    ...f,
    hasChildren: Boolean(f.hasChildren || hasExistingChildren),
    isExpanded: existing.isExpanded,
    isLoaded: hasExistingChildren || existing.isLoaded,
    isLoading: false,
    children: hasExistingChildren ? defined(existing.children) : [],
  };
}
export function folderTreeRowNeedsCommit(
  existing: FolderNode,
  next: FolderNode,
): boolean {
  return (
    existing.hasChildren !== next.hasChildren ||
    existing.documentsCount !== next.documentsCount ||
    existing.name !== next.name ||
    existing.position !== next.position
  );
}
export function patchFolderNodeInMap(
  map: Map<string, FolderNode>,
  folderId: string,
  nextNode: FolderNode,
): void {
  map.set(folderId, nextNode);
  const parentId = nextNode.parentId;
  if (!parentId) {
    return;
  }
  const parent = map.get(parentId);
  if (!parent?.children?.length) {
    return;
  }
  const childIndex = parent.children.findIndex(
    (child) => child.id === folderId,
  );
  if (childIndex < 0) {
    return;
  }
  const nextChildren = [...parent.children];
  nextChildren[childIndex] = nextNode;
  map.set(parentId, { ...parent, children: nextChildren });
}
export function applyLazyChildrenInPlace(
  map: Map<string, FolderNode>,
  folderId: string,
  childFolders: TreeFolder[],
): boolean {
  const node = map.get(folderId);
  if (!node) {
    return false;
  }
  const childNodes = buildChildNodesFromRows(map, childFolders, node.children);
  const nextChildIds = new Set(childNodes.map((child) => child.id));
  for (const existingChild of node.children ?? []) {
    if (!nextChildIds.has(existingChild.id)) {
      deleteSubtreeNodes(map, existingChild.id);
    }
  }
  for (const child of childNodes) {
    map.set(child.id, child);
  }
  const nextNode: FolderNode = {
    ...node,
    children: childNodes,
    isLoaded: true,
    isLoading: false,
    isExpanded: node.isExpanded,
  };
  if (
    node.isLoaded &&
    !node.isLoading &&
    node.isExpanded === nextNode.isExpanded &&
    node.children?.length === childNodes.length &&
    (node.children ?? []).every((ch, index) => ch === childNodes[index])
  ) {
    return false;
  }
  patchFolderNodeInMap(map, folderId, nextNode);
  return true;
}
function buildChildNodesFromRows(
  map: Map<string, FolderNode>,
  childFolders: TreeFolder[],
  existingChildren: FolderNode[] | undefined,
): FolderNode[] {
  const existingById = new Map(
    (existingChildren ?? []).map((child) => [child.id, child]),
  );
  return childFolders
    .map((row) => {
      const existing = map.get(row.id) ?? existingById.get(row.id);
      return existing
        ? mergeInitialFolderRow(existing, row)
        : createFolderNode(row);
    })
    .toSorted(sortNodesByPosition);
}
function collectSubtreeNodeIds(
  nodes: Map<string, FolderNode>,
  rootId: string,
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const stack = [rootId];
  while (stack.length > 0) {
    const id = stack.pop();
    if (id === undefined) continue;
    if (seen.has(id)) {
      continue;
    }
    seen.add(id);
    const n = nodes.get(id);
    if (!n) {
      continue;
    }
    out.push(id);
    for (const ch of n.children ?? []) {
      stack.push(ch.id);
    }
  }
  return out;
}
function deleteSubtreeNodes(map: Map<string, FolderNode>, rootId: string) {
  for (const id of collectSubtreeNodeIds(map, rootId)) {
    map.delete(id);
  }
}
/** Drop root rows (and their loaded subtrees) missing from a fresh tree-root payload. */
export function pruneMissingLazyRootFolders(
  map: Map<string, FolderNode>,
  nextRootFolders: ReadonlyArray<Pick<TreeFolder, "id">>,
): boolean {
  const nextIds = new Set(nextRootFolders.map((f) => f.id));
  const toRemove: string[] = [];
  for (const node of map.values()) {
    if (node.parentId == null && !nextIds.has(node.id)) {
      toRemove.push(node.id);
    }
  }
  if (toRemove.length === 0) return false;
  for (const id of toRemove) {
    deleteSubtreeNodes(map, id);
  }
  return true;
}
