import "server-only";

import { MAX_TREE_DEPTH } from "@/features/content/server/nodes/service/helpers/treeDepth";
import { ApiError } from "@/lib/api/errors";
import { defined } from "@/lib/defined";
import type { FolderTreeNode } from "@/lib/types/folderTree";

/** Path text is materialized per node; cap the total so a deep room cannot
 *  OOM an export (names are ≤255 chars, depth ≤64). */
const MAX_TOTAL_PATH_CHARS = 128 * 1024 * 1024;

export function buildSortedFolderTree(
  folders: Array<{ id: string; name: string; parentId: string | null }>,
): FolderTreeNode[] {
  const folderMap = new Map<
    string,
    FolderTreeNode & { children: FolderTreeNode[] }
  >();
  const rootFolders: Array<FolderTreeNode & { children: FolderTreeNode[] }> =
    [];

  for (const f of folders) {
    folderMap.set(f.id, {
      id: f.id,
      name: f.name,
      parentId: f.parentId,
      children: [],
    });
  }

  for (const f of folders) {
    const folderItem = folderMap.get(f.id);
    if (!folderItem) continue;
    const parent = f.parentId ? folderMap.get(f.parentId) : undefined;
    if (parent) parent.children.push(folderItem);
    else rootFolders.push(folderItem);
  }

  const compareNames = (left: FolderTreeNode, right: FolderTreeNode) =>
    left.name.localeCompare(right.name) || left.id.localeCompare(right.id);
  const pending: FolderTreeNode[] = [...rootFolders];
  const visited = new Set<string>();

  while (pending.length > 0) {
    const folder = pending.pop();
    if (!folder || visited.has(folder.id)) continue;
    visited.add(folder.id);
    folder.children?.sort(compareNames);
    if (folder.children) {
      for (const child of folder.children) pending.push(child);
    }
  }

  return rootFolders.sort(compareNames);
}

/** Each row's path from the parent chain (`/Grandparent/Parent/Row`). */
export function buildNodePaths(
  nodes: Array<{ id: string; name: string; parentId: string | null }>,
  maxTotalChars: number = MAX_TOTAL_PATH_CHARS,
): Map<string, string> {
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const paths = new Map<string, string>();
  let totalChars = 0;

  // Memoized walk: resolve each chain once, then reuse ancestor results.
  const resolvePath = (node: (typeof nodes)[number]): string => {
    const cached = paths.get(node.id);
    if (cached) return cached;
    const chain: (typeof nodes)[number][] = [];
    const seen = new Set<string>();
    let current: (typeof nodes)[number] | undefined = node;
    // A node at depth N has N + 1 chain entries (itself + ancestors), and
    // MAX_TREE_DEPTH is the deepest legal node - so the walk must reach N + 1.
    while (
      current &&
      !seen.has(current.id) &&
      !paths.has(current.id) &&
      chain.length <= MAX_TREE_DEPTH
    ) {
      seen.add(current.id);
      chain.push(current);
      current = current.parentId ? nodeById.get(current.parentId) : undefined;
    }
    let suffix = current ? paths.get(current.id) : undefined;
    for (let i = chain.length - 1; i >= 0; i -= 1) {
      const entry = defined(chain[i]);
      suffix = `${suffix ?? ""}/${entry.name}`;
      paths.set(entry.id, suffix);
      // Each node is counted once (memoized ancestors are not recounted).
      totalChars += suffix.length;
      if (totalChars > maxTotalChars) {
        throw new ApiError({
          code: "payload_too_large",
          message:
            "This dataroom is too large to export in one file. Download it in smaller parts.",
        });
      }
    }
    return paths.get(node.id) ?? `/${node.name}`;
  };

  for (const node of nodes) resolvePath(node);

  return paths;
}
