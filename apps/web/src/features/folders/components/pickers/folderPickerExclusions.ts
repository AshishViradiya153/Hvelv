type FolderLike = { id: string; parentId: string | null };

/** Expand excludes to descendants, mirroring the server tree's scoped
 * descendant resolution: a folder's own child must not be offered. */
export function expandExcludedFolderIds(
  folders: readonly FolderLike[],
  excludeFolderIds: readonly string[],
): Set<string> {
  const excluded = new Set<string>();
  if (excludeFolderIds.length === 0) return excluded;

  const childrenByParent = new Map<string, string[]>();
  for (const folder of folders) {
    if (!folder.parentId) continue;
    const children = childrenByParent.get(folder.parentId) ?? [];
    children.push(folder.id);
    childrenByParent.set(folder.parentId, children);
  }

  const stack = [...excludeFolderIds];
  while (stack.length > 0) {
    const id = stack.pop();
    if (id === undefined || excluded.has(id)) continue;
    excluded.add(id);
    for (const childId of childrenByParent.get(id) ?? []) {
      stack.push(childId);
    }
  }
  return excluded;
}
