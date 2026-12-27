"use client";

import * as React from "react";
import type { GridColumn } from "@glideapps/glide-data-grid";

import { getGridCellLayoutMetrics } from "../../../lib/glideGridTheme";
import type { SheetViewerZoomLevel } from "../../viewerToolbarZoom";
import {
  CSV_DEFAULT_ROW_HEIGHT,
  CSV_MAX_COL_AUTO_WIDTH,
  CSV_MIN_COL_WIDTH,
  CSV_ROW_BATCH_SIZE,
  type ColumnWidthMap,
  type RowHeight,
} from "../constants";
import {
  computeFitColumnWidths,
  getDefaultColumnWidth,
  hasCustomColumnWidths,
} from "../lib/csvViewerUtils";

type CsvViewerLayoutOptions = {
  headers: string[];
  rows: string[][];
  rowOrder: number[];
};

export function useCsvViewerLayout({
  headers,
  rows,
  rowOrder,
}: CsvViewerLayoutOptions) {
  const [zoom, setZoom] = React.useState<SheetViewerZoomLevel>(1);
  const [columnWidths, setColumnWidths] = React.useState<ColumnWidthMap>({});
  const [baseRowHeight, setBaseRowHeight] = React.useState<RowHeight>(
    CSV_DEFAULT_ROW_HEIGHT,
  );

  const updateColumnWidths = React.useCallback(
    (
      updater: ColumnWidthMap | ((current: ColumnWidthMap) => ColumnWidthMap),
    ) => {
      setColumnWidths(updater);
    },
    [],
  );

  const scale = React.useCallback(
    (value: number) => Math.round(value * zoom),
    [zoom],
  );

  const layoutMetrics = React.useMemo(
    () => getGridCellLayoutMetrics(scale),
    [scale],
  );

  const getBaseColumnWidth = React.useCallback(
    (index: number) => columnWidths[index] ?? getDefaultColumnWidth(index),
    [columnWidths],
  );

  const handleFitColumns = React.useCallback(() => {
    if (headers.length === 0 || rows.length === 0) return;

    const sampleCount = Math.min(CSV_ROW_BATCH_SIZE, rows.length);
    const sampleRows: string[][] = [];
    for (let i = 0; i < sampleCount; i += 1) {
      const srcRow = rowOrder[i];
      if (srcRow === undefined) continue;
      const row = rows[srcRow];
      if (row !== undefined) sampleRows.push(row);
    }

    const fitted = computeFitColumnWidths(headers, sampleRows, {
      cellFont: layoutMetrics.cellFont,
      headerMeasureFont: layoutMetrics.headerMeasureFont,
      horizontalPadding: layoutMetrics.horizontalPadding,
      minWidth: scale(CSV_MIN_COL_WIDTH),
      maxWidth: scale(CSV_MAX_COL_AUTO_WIDTH),
    });

    updateColumnWidths(
      Object.fromEntries(
        Object.entries(fitted).map(([col, width]) => [
          Number(col),
          Math.round(Number(width) / zoom),
        ]),
      ),
    );
  }, [headers, layoutMetrics, rowOrder, rows, scale, updateColumnWidths, zoom]);

  const handleResetColumns = React.useCallback(() => {
    updateColumnWidths({});
  }, [updateColumnWidths]);

  const hasCustomWidths = hasCustomColumnWidths(columnWidths);

  const onColumnResize = React.useCallback(
    (_col: GridColumn, newSize: number, colIndex: number) => {
      updateColumnWidths((current) => ({
        ...current,
        [colIndex]: Math.max(CSV_MIN_COL_WIDTH, Math.round(newSize / zoom)),
      }));
    },
    [updateColumnWidths, zoom],
  );

  return {
    zoom,
    onZoomChange: setZoom,
    columnWidths,
    baseRowHeight,
    onRowHeightChange: setBaseRowHeight,
    scale,
    layoutMetrics,
    getBaseColumnWidth,
    hasCustomWidths,
    onFitColumns: handleFitColumns,
    onResetColumns: handleResetColumns,
    onColumnResize,
  };
}
