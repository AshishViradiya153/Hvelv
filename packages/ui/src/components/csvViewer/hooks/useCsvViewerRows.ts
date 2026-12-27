"use client";

import * as React from "react";

import {
  identityOrder,
  nextSort,
  sortRowOrder,
  type SortState,
} from "../../../lib/csvSort";

export function useCsvViewerRows(
  rows: string[][],
  onClearSelection: () => void,
) {
  const [sort, setSort] = React.useState<SortState | null>(null);

  const rowOrder = React.useMemo(
    () => (sort ? sortRowOrder(rows, sort) : identityOrder(rows.length)),
    [rows, sort],
  );

  const onHeaderClicked = React.useCallback(
    (colIndex: number) => {
      setSort((prev) => nextSort(prev, colIndex));
      onClearSelection();
    },
    [onClearSelection],
  );

  return { sort, rowOrder, onHeaderClicked };
}
