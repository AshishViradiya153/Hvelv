const LABEL_SEP = " / ";

export type FolderLabelRow = {
  id: string;
  name: string;
  parentId: string | null;
};

/** Transient "a / b / c" labels from the parent chain; no persisted path. */
export function folderDisplayLabels(
  items: ReadonlyArray<FolderLabelRow>,
): Map<string, string> {
  const byId = new Map(items.map((f) => [f.id, f]));
  const cache = new Map<string, string>();
  const labelOf = (id: string): string => {
    const cached = cache.get(id);
    if (cached !== undefined) return cached;
    const parts: string[] = [];
    const seen = new Set<string>();
    let current: string | null | undefined = id;
    while (current && !seen.has(current)) {
      seen.add(current);
      const row = byId.get(current);
      if (!row) break;
      parts.unshift(row.name);
      current = row.parentId;
    }
    const label = parts.join(LABEL_SEP);
    cache.set(id, label);
    return label;
  };
  const out = new Map<string, string>();
  for (const f of items) out.set(f.id, labelOf(f.id));
  return out;
}

export const ORG_FOLDER_ROOT = "__root__";

export const DATAROOM_FOLDER_ROOT = "__dr_root__";
