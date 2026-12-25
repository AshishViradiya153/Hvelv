import { isSingleEmail } from "@hvelv/shared/lib/recipientEmails";

import { createTextWidthMeasurer } from "../../../lib/csvTextMetrics";
import {
  isLikelySingleUrl,
  normalizePromptUrl,
} from "../../../lib/promptComposerUrls";
import {
  CSV_DEFAULT_COL_WIDTH,
  CSV_DEFAULT_FIRST_COL_WIDTH,
  CSV_ROW_BATCH_SIZE,
  type ColumnWidthMap,
} from "../constants";
import type { CsvCellLink, GlideDataGridModule, GridSelection } from "../types";

export function getDefaultColumnWidth(index: number) {
  return index === 0 ? CSV_DEFAULT_FIRST_COL_WIDTH : CSV_DEFAULT_COL_WIDTH;
}

export function hasCustomColumnWidths(columnWidths: ColumnWidthMap) {
  return Object.keys(columnWidths).length > 0;
}

export function computeFitColumnWidths(
  headers: string[],
  rows: string[][],
  options: {
    cellFont: string;
    headerMeasureFont: string;
    horizontalPadding: number;
    maxWidth: number;
    minWidth: number;
  },
) {
  const widths: ColumnWidthMap = {};
  const sampleRows =
    rows.length <= CSV_ROW_BATCH_SIZE
      ? rows
      : rows.slice(0, CSV_ROW_BATCH_SIZE);
  const measureCell = createTextWidthMeasurer(options.cellFont);
  const measureHeader = createTextWidthMeasurer(options.headerMeasureFont);

  for (let col = 0; col < headers.length; col += 1) {
    let contentWidth = measureHeader(headers[col] ?? "");

    for (const row of sampleRows) {
      contentWidth = Math.max(contentWidth, measureCell(row[col] ?? ""));
    }

    widths[col] = Math.min(
      options.maxWidth,
      Math.max(
        options.minWidth,
        Math.ceil(contentWidth + options.horizontalPadding),
      ),
    );
  }

  return widths;
}

export function createCsvCellSelection(
  glide: GlideDataGridModule,
  col: number,
  row: number,
): GridSelection {
  return {
    columns: glide.CompactSelection.empty(),
    rows: glide.CompactSelection.empty(),
    current: {
      cell: [col, row],
      range: { x: col, y: row, width: 1, height: 1 },
      rangeStack: [],
    },
  };
}

export function openCsvCellLink(href: string) {
  window.open(href, "_blank", "noopener,noreferrer");
}

function resolveCsvCellLink(value: string): CsvCellLink | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const mailtoMatch = /^mailto:(.+)$/i.exec(trimmed);
  if (mailtoMatch) {
    const email = mailtoMatch[1]?.trim();
    if (email && isSingleEmail(email)) {
      return { href: trimmed, label: email };
    }
  }

  if (isSingleEmail(trimmed)) {
    return {
      href: `mailto:${trimmed}`,
      label: trimmed,
    };
  }

  if (isLikelySingleUrl(trimmed)) {
    return {
      href: normalizePromptUrl(trimmed),
      label: trimmed,
    };
  }

  return null;
}

/** Values repeat heavily (emails, domains, URLs) - cache per distinct value. */
export function createCellLinkResolver(maxEntries = 5000) {
  const cache = new Map<string, CsvCellLink | null>();

  return (value: string) => {
    const cached = cache.get(value);
    if (cached !== undefined) return cached;

    const link = resolveCsvCellLink(value);
    if (cache.size >= maxEntries) cache.clear();
    cache.set(value, link);
    return link;
  };
}

export function defaultDelimitedFileName(
  fileName?: string,
  src?: string,
): string {
  if (fileName?.trim()) return fileName;
  if (src?.toLowerCase().includes(".tsv")) return "data.tsv";
  return "data.csv";
}
