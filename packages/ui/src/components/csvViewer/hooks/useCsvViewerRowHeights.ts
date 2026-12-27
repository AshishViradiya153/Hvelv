"use client";

import * as React from "react";

import type { SortState } from "../../../lib/csvSort";
import {
  computeWrappedLineCount,
  createTextWidthMeasurer,
} from "../../../lib/csvTextMetrics";
import { getGridCellLayoutMetrics } from "../../../lib/glideGridTheme";
import {
  CSV_MAX_WRAP_LINES,
  type ColumnWidthMap,
  type RowHeight,
} from "../constants";

type CsvViewerRowHeightsOptions = {
  zoom: number;
  baseRowHeight: RowHeight;
  columnWidths: ColumnWidthMap;
  headers: string[];
  getBaseColumnWidth: (index: number) => number;
  layoutMetrics: ReturnType<typeof getGridCellLayoutMetrics>;
  rowOrder: number[];
  rows: string[][];
  scale: (value: number) => number;
  sort: SortState | null;
};

export function useCsvViewerRowHeights({
  zoom,
  baseRowHeight,
  columnWidths,
  headers,
  getBaseColumnWidth,
  layoutMetrics,
  rowOrder,
  rows,
  scale,
  sort,
}: CsvViewerRowHeightsOptions) {
  const [wrapText, setWrapText] = React.useState(false);

  const scaledRowHeight = scale(baseRowHeight);
  const rowHeightCacheRef = React.useRef<Map<number, number>>(new Map());
  const measureTextRef = React.useRef<(value: string) => number>(() => 0);

  React.useEffect(() => {
    measureTextRef.current = createTextWidthMeasurer(layoutMetrics.cellFont);
  }, [layoutMetrics.cellFont]);

  React.useEffect(() => {
    rowHeightCacheRef.current.clear();
  }, [
    wrapText,
    zoom,
    baseRowHeight,
    columnWidths,
    sort,
    rows,
    headers,
    rowOrder,
    layoutMetrics.fontSize,
    layoutMetrics.horizontalPadding,
    layoutMetrics.verticalPadding,
    layoutMetrics.lineHeight,
  ]);

  const handleWrapTextChange = React.useCallback((nextWrapText: boolean) => {
    rowHeightCacheRef.current.clear();
    setWrapText(nextWrapText);
  }, []);

  const getRowHeight = React.useCallback(
    (rowIndex: number) => {
      if (!wrapText) return scaledRowHeight;

      const cached = rowHeightCacheRef.current.get(rowIndex);
      if (cached !== undefined) return cached;

      const srcRow = rowOrder[rowIndex];
      const row = srcRow === undefined ? undefined : rows[srcRow];
      if (!row) {
        rowHeightCacheRef.current.set(rowIndex, scaledRowHeight);
        return scaledRowHeight;
      }

      const availableWidthForText = (colIndex: number) =>
        Math.max(
          0,
          scale(getBaseColumnWidth(colIndex)) - layoutMetrics.horizontalPadding,
        );

      const measureText = measureTextRef.current;
      const lineHeightPx = layoutMetrics.fontSize * layoutMetrics.lineHeight;
      const basePx = scaledRowHeight;
      let maxHeight = basePx;

      for (let col = 0; col < headers.length; col += 1) {
        const value = row[col] ?? "";
        if (!value) continue;

        const lines = computeWrappedLineCount(
          value,
          availableWidthForText(col),
          measureText,
          CSV_MAX_WRAP_LINES,
        );

        const cellHeight = Math.ceil(
          lines * lineHeightPx + layoutMetrics.verticalPadding,
        );
        if (cellHeight > maxHeight) {
          maxHeight = cellHeight;
          if (lines >= CSV_MAX_WRAP_LINES) break;
        }
      }

      rowHeightCacheRef.current.set(rowIndex, maxHeight);
      return maxHeight;
    },
    [
      getBaseColumnWidth,
      headers,
      layoutMetrics.fontSize,
      layoutMetrics.horizontalPadding,
      layoutMetrics.lineHeight,
      layoutMetrics.verticalPadding,
      rows,
      rowOrder,
      scale,
      scaledRowHeight,
      wrapText,
    ],
  );

  return { wrapText, onWrapTextChange: handleWrapTextChange, getRowHeight };
}
