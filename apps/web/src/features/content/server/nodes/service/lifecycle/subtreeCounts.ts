import "server-only";

/** Recursive docs + child-folder totals under a folder (excludes the root). */
export type SubtreeCounts = {
  documents: number;
  folders: number;
};

export const EMPTY_SUBTREE_COUNTS: SubtreeCounts = {
  documents: 0,
  folders: 0,
};

export function subtreeCountsOrEmpty(
  counts: SubtreeCounts | undefined | null,
): SubtreeCounts {
  return counts ?? EMPTY_SUBTREE_COUNTS;
}
