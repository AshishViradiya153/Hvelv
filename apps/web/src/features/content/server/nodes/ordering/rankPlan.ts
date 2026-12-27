/** A sibling row as far as rank maintenance is concerned. */
export type RankableSibling = {
  id: string;
  position: string;
  indexNumber: number | null;
};

/** Dense display ranks for ranked siblings in list (position) order. Position
 *  is the ordering key; ranks only feed the "1.0" label and next-insert hint,
 *  so closing gaps cannot reorder anything. Null ranks (sections) stay null. */
export function planRankRebalance(
  rows: readonly RankableSibling[],
): Map<string, number> {
  const ranked = rows
    .filter((row) => row.indexNumber !== null)
    .toSorted((a, b) => {
      if (a.position !== b.position) return a.position < b.position ? -1 : 1;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
  return new Map(ranked.map((row, index) => [row.id, index + 1]));
}
