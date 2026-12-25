"use client";

import * as React from "react";
import type {
  GridCell,
  GridCellKind,
  GridColumn,
  Item,
} from "@glideapps/glide-data-grid";
import { useTheme } from "next-themes";

import { sortHeaderTitle, type SortState } from "../../../lib/csvSort";
import { gridTheme } from "../../../lib/glideGridTheme";
import { openCsvCellLink } from "../lib/csvViewerUtils";
import type { CsvCellLink, GlideDataGridModule } from "../types";

export function useCsvViewerIsDark() {
  const { resolvedTheme } = useTheme();
  return resolvedTheme === "dark";
}

type CsvViewerGridOptions = {
  getBaseColumnWidth: (index: number) => number;
  glide: GlideDataGridModule | null;
  headers: string[];
  isDark: boolean;
  resolveCellLink: (value: string) => CsvCellLink | null;
  rowOrder: number[];
  rows: string[][];
  scale: (value: number) => number;
  sort: SortState | null;
  wrapText: boolean;
};

export function useCsvViewerGrid({
  getBaseColumnWidth,
  glide,
  headers,
  isDark,
  resolveCellLink,
  rowOrder,
  rows,
  scale,
  sort,
  wrapText,
}: CsvViewerGridOptions) {
  const theme = React.useMemo(() => gridTheme(isDark, scale), [isDark, scale]);

  const columns = React.useMemo<GridColumn[]>(
    () =>
      Array.from({ length: Math.max(1, headers.length) }, (_, index) => ({
        id: `column-${index}`,
        title: sortHeaderTitle(
          headers[index] ?? `Column ${index + 1}`,
          index,
          sort,
        ),
        width: scale(getBaseColumnWidth(index)),
      })),
    [getBaseColumnWidth, headers, scale, sort],
  );

  const getCellContent = React.useCallback(
    ([col, row]: Item): GridCell => {
      const srcRow = rowOrder[row];
      const value = srcRow === undefined ? "" : (rows[srcRow]?.[col] ?? "");
      const textKind = glide?.GridCellKind.Text as GridCellKind.Text;
      const link = resolveCellLink(value);

      if (link && glide) {
        const uriKind = glide.GridCellKind.Uri;

        return {
          kind: uriKind,
          data: link.href,
          displayData: link.label,
          allowOverlay: false,
          readonly: true,
          hoverEffect: true,
          onClickUri: () => {
            openCsvCellLink(link.href);
          },
        };
      }

      return {
        kind: textKind,
        data: value,
        displayData: value,
        allowWrapping: wrapText,
        allowOverlay: false,
        readonly: true,
      };
    },
    [glide, resolveCellLink, rows, rowOrder, wrapText],
  );

  return { theme, columns, getCellContent };
}
