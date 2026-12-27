export type Positioned = {
  position?: string | null | undefined;
  id: string;
};

export function comparePositions(
  a: string | null | undefined,
  b: string | null | undefined,
): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function compareByPosition(a: Positioned, b: Positioned): number {
  const byPos = comparePositions(a.position, b.position);
  if (byPos !== 0) return byPos;
  // Byte order: matches the SQL `COLLATE "C"` position ordering byte-for-byte.
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function compareViewerItem(a: Positioned, b: Positioned): number {
  return compareByPosition(a, b);
}

export function sortViewerItems<T extends Positioned>(items: T[]): T[] {
  return items.toSorted(compareViewerItem);
}

export function sortViewerEntries<
  const TEntry extends {
    readonly type: "folder" | "document" | "section";
    readonly item: Positioned;
  },
>(entries: readonly TEntry[]): TEntry[] {
  return [...entries].toSorted((a, b) => compareViewerItem(a.item, b.item));
}
