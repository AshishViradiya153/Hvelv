import "server-only";

import { exportTruncationNotice } from "@hvelv/shared/lib/exportTruncation";
import { sourceMessageText, type MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import type { ExportFormat } from "@/features/content/shared/exports/exportColumns.ts";
import {
  clampExcelCell,
  csvDocument,
  jsonDocument,
  pickColumns,
  type ExportCell,
} from "@/features/content/shared/exports/pipeline/serialize.ts";
import { normalizeTimeZone } from "@/lib/localization/tz";

function exportTz(timezone: string | undefined): string {
  // Canonicalize (aliases/case) and fall back to UTC for anything the
  // runtime cannot format, so export columns never throw mid-stream.
  return normalizeTimeZone(timezone) ?? "UTC";
}

export function isoFromDate(date: Date | null | undefined): string {
  if (!date) return "";
  return date.toISOString();
}

export function isoFromDateString(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return date.toISOString();
}

function resolveExportCols<T extends string>(
  cols: readonly T[] | undefined,
  all: readonly T[],
): T[] {
  if (cols == null) return [...all];
  return [...cols];
}

/** Travels into the file so a partial export is never mistaken for a complete one. */
export type ExportTruncation = {
  /** Rows written to the file. */
  exportedRows: number;
  /** Rows matched, when countable; absent when an in-memory filter makes it not a row count. */
  totalRows?: number | undefined;
  /** The cap that was hit. */
  maxRows: number;
};

export type ExportOptions<T extends string> = {
  translate?: MsgTr | undefined;
  timezone?: string | undefined;
  columns?: readonly T[] | undefined;
  /** Set when the export is a subset of the matching rows. */
  truncation?: ExportTruncation | undefined;
  /** Extra JSON envelope metadata (e.g. the contact a visit list belongs to). */
  jsonMeta?: (() => Record<string, unknown>) | undefined;
};

function mapExportRows<TItem, TCol extends string>(
  items: TItem[],
  toRow: (item: TItem) => Record<TCol, ExportCell>,
): Array<Record<TCol, ExportCell>> {
  return items.map((item) => toRow(item));
}

/** Rows under `data`, context under `meta`; truncation is metadata, not a row. */
function tabularJson<T extends string>(
  rows: Array<Record<T, ExportCell>>,
  allCols: readonly T[],
  options?: ExportOptions<T>,
): string {
  const cols = resolveExportCols(options?.columns, allCols);
  const data = pickColumns(rows, cols);
  const truncation = options?.truncation;
  const timezone = exportTz(options?.timezone);
  return jsonDocument({
    data,
    meta: {
      generatedAt: new Date().toISOString(),
      timezone,
      columns: [...cols],
      exportedRows: data.length,
      truncated: truncation != null,
      ...(truncation
        ? {
            maxRows: truncation.maxRows,
            ...(truncation.totalRows != null
              ? { totalRows: truncation.totalRows }
              : {}),
          }
        : {}),
      ...(options?.jsonMeta?.() ?? {}),
    },
  });
}

/** A cell as the XLSX writer accepts it; Dates stay ISO like every format. */
function toSheetCell(value: ExportCell): string | number | boolean {
  if (value == null) return "";
  if (value instanceof Date) return value.toISOString();
  // One long cell would throw and fail the whole export.
  if (typeof value === "string") return clampExcelCell(value);
  return value;
}

async function tabularXlsx<T extends string>(
  rows: Array<Record<T, ExportCell>>,
  allCols: readonly T[],
  options?: ExportOptions<T>,
): Promise<Uint8Array> {
  const XLSX = await import("xlsx");
  const cols = resolveExportCols(options?.columns, allCols);
  const translate = options?.translate ?? sourceMessageText;
  // Cells keep their type: strings stay strings (a leading "=" is never a
  // formula in an XLSX string cell), numbers stay numbers.
  const aoa: Array<Array<string | number | boolean>> = [
    [...cols],
    ...rows.map((row) => cols.map((col) => toSheetCell(row[col]))),
  ];
  if (options?.truncation) {
    // The sheet says it is partial, so nobody reads the row count as truth.
    aoa.push([exportTruncationNotice(translate, options.truncation)]);
  }
  const sheet = XLSX.utils.aoa_to_sheet(aoa);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "Export");
  const buffer = XLSX.write(workbook, {
    bookType: "xlsx",
    type: "buffer",
  }) as Buffer;
  return new Uint8Array(buffer);
}

export type ExportBuilders = {
  csv: () => string;
  json: () => string;
  xlsx: () => Promise<Uint8Array>;
};

/** The three formats of one export from one row mapper; identical schema in all. */
export function tabularExport<TItem, TCol extends string>(
  items: TItem[],
  allCols: readonly TCol[],
  toRow: (item: TItem) => Record<TCol, ExportCell>,
  options?: ExportOptions<TCol>,
): ExportBuilders {
  const rows = () => mapExportRows(items, toRow);
  return {
    csv: () => {
      const cols = resolveExportCols(options?.columns, allCols);
      const translate = options?.translate ?? sourceMessageText;
      return csvDocument({
        rows: rows(),
        columns: cols,
        notice: options?.truncation
          ? exportTruncationNotice(translate, options.truncation)
          : undefined,
      });
    },
    json: () => tabularJson(rows(), allCols, options),
    xlsx: () => tabularXlsx(rows(), allCols, options),
  };
}

/** Stem says what the file is, optional slug says which one; every export is named the same way. */
export function exportFilename(
  format: ExportFormat,
  stem: string,
  options?: { slug?: string | undefined },
): string {
  const slug = slugExportName(options?.slug ?? "");
  return datedExportFilename(slug ? `${stem}-${slug}` : stem, format);
}

function slugExportName(raw: string, max = 80): string {
  return raw
    .replace(/[^\w.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, max);
}

function datedExportFilename(stem: string, format: ExportFormat): string {
  const stamp = new Date().toISOString().slice(0, 10);
  return `${stem}-${stamp}.${format}`;
}
