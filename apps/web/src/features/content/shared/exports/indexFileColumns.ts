import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import {
  isExportFormat,
  type ExportFormat,
} from "@hvelv/shared/lib/exportFormat";
import { type MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { parseCols } from "@/features/content/shared/exports/exportColumns.ts";
import { valueToText } from "@/lib/utils/text/format";

export const ALL_COLS = [
  "name",
  "type",
  "path",
  "version",
  "pages",
  "size",
  "onlineLink",
  "mimeType",
  "addedAt",
  "lastUpdatedAt",
] as const;

export type IndexFileCol = (typeof ALL_COLS)[number];

export type IndexFileFormat = ExportFormat;

export const DEFAULT_COLS = [
  "name",
  "type",
  "path",
  "version",
  "pages",
  "size",
  "onlineLink",
] as const satisfies readonly IndexFileCol[];

/** Header labels; IndexRow keeps the source-locale keys internally. */
export const COL_LABELS: Record<IndexFileCol, MessageDescriptor> = {
  name: msg`Name`,
  type: msg`Type`,
  path: msg`Path`,
  version: msg`Version`,
  pages: msg`Pages`,
  size: msg`Size`,
  onlineLink: msg`Online Link`,
  mimeType: msg`MIME Type`,
  addedAt: msg`Added At`,
  lastUpdatedAt: msg`Last Updated At`,
};

const COL_WIDTHS: Record<IndexFileCol, number> = {
  name: 40,
  type: 14,
  path: 40,
  version: 10,
  pages: 8,
  size: 10,
  onlineLink: 60,
  mimeType: 16,
  addedAt: 24,
  lastUpdatedAt: 24,
};

/** One index entry keyed by stable column ids; labels exist only at render time. */
export type IndexRow = {
  name: string;
  type: string;
  path: string;
  version?: number | "" | undefined;
  pages?: number | "" | undefined;
  size?: number | "" | undefined;
  onlineLink?: string | undefined;
  mimeType?: string | undefined;
  addedAt?: string | undefined;
  lastUpdatedAt?: string | undefined;
};

function blankableNumber(value: unknown): number | "" {
  return value === "" || value === undefined ? "" : (value as number);
}

export function indexColWidths(
  cols: readonly IndexFileCol[],
): { wch: number }[] {
  return cols.map((col) => ({ wch: COL_WIDTHS[col] }));
}

export function parseIndexFileFormat(raw: unknown): IndexFileFormat {
  return isExportFormat(raw) ? raw : "xlsx";
}

/** Omitted → all columns; provided but empty/invalid → `null` so the caller can 400. */
export function resolveIndexFileCols(raw: unknown): IndexFileCol[] | null {
  if (raw === undefined || raw === null) return [...ALL_COLS];

  const joined = Array.isArray(raw)
    ? raw.map(String).join(",")
    : typeof raw === "string"
      ? raw
      : null;
  if (joined === null) return null;

  const parsed = parseCols(joined, ALL_COLS);
  if (!parsed) return null;

  const selected = new Set(parsed);
  return ALL_COLS.filter((col) => selected.has(col));
}

/** Every format is keyed by stable column ids, never translated labels. */
export function projectIndexRows(
  rows: readonly IndexRow[],
  cols: readonly IndexFileCol[],
): Record<string, unknown>[] {
  return rows.map((row) => {
    const out: Record<string, unknown> = {};
    for (const col of cols) out[col] = row[col] ?? "";
    return out;
  });
}

/** Size column value in MB. Normal files keep two decimals; sub-10 KB files
 *  keep two significant digits so a small file never displays as 0 MB. */
export function bytesToMB(bytes: number): number {
  if (!Number.isFinite(bytes) || bytes <= 0) return 0;
  const mb = bytes / (1024 * 1024);
  return Number(mb >= 0.01 ? mb.toFixed(2) : mb.toPrecision(2));
}

export function getSafeSheetName(name: string, translate: MsgTr): string {
  const trimmed = name.trim() || translate(msg`Dataroom Index`);
  const invalidChars = [":", "\\", "/", "?", "*", "[", "]"] as const;
  const sanitized = invalidChars.reduce(
    (acc, ch) => acc.split(ch).join(" "),
    trimmed,
  );
  // Excel rejects leading/trailing apostrophes and the reserved "History";
  // truncation can itself create a trailing apostrophe.
  const bounded = [...sanitized.replace(/^'+|'+$/g, "").trim()]
    .slice(0, 31)
    .join("")
    .replace(/'+$/g, "");
  // Sheet names are identifiers, not UI copy.
  // eslint-disable-next-line lingui/no-unlocalized-strings
  if (!bounded) return "Index";
  // eslint-disable-next-line lingui/no-unlocalized-strings
  return bounded.toLowerCase() === "history" ? "History Index" : bounded;
}

export function normalizeIndexRow(
  row: Partial<Record<IndexFileCol, unknown>>,
): IndexRow {
  return {
    name: valueToText(row.name),
    type: valueToText(row.type),
    path: valueToText(row.path),
    version: blankableNumber(row.version),
    pages: blankableNumber(row.pages),
    size: blankableNumber(row.size),
    onlineLink: valueToText(row.onlineLink),
    mimeType: valueToText(row.mimeType),
    addedAt: valueToText(row.addedAt),
    lastUpdatedAt: valueToText(row.lastUpdatedAt),
  };
}

export function absoluteOrJoin(origin: string | null, path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  if (!origin) return path;
  return `${origin}${path.startsWith("/") ? "" : "/"}${path}`;
}
