import "server-only";

export type PathNode = { id: string; parentId: string | null; name: string };

/** Memoized "/a/b" resolver, cycle-safe so a corrupt parentId loop cannot overflow the stack. */
export function folderPathResolver(
  rows: readonly PathNode[],
): (id: string) => string {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const cache = new Map<string, string>();
  const visiting = new Set<string>();

  const resolve = (id: string): string => {
    const cached = cache.get(id);
    if (cached !== undefined) return cached;
    const node = byId.get(id);
    if (!node || visiting.has(id)) return "";
    visiting.add(id);
    const parentPath = node.parentId ? resolve(node.parentId) : "";
    visiting.delete(id);
    const path = `${parentPath}/${node.name}`.replace(/^\/+/, "/");
    cache.set(id, path);
    return path;
  };

  return resolve;
}
