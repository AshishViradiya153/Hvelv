import { csvRows } from "@hvelv/shared/lib/csv";

/** A cell keeps its real type until a format decides: CSV stringifies, XLSX
 * writes numbers/booleans, JSON preserves, Dates serialize to ISO 8601. */
export type ExportCell = string | number | boolean | Date | null;

export type ExportJsonMeta = {
  generatedAt: string;
  timezone: string;
  columns: readonly string[];
  exportedRows: number;
  truncated: boolean;
  maxRows?: number | undefined;
  totalRows?: number | undefined;
};

/** Excel's hard cell limit, in UTF-16 code units. */
export const EXCEL_MAX_CELL_LENGTH = 32_767;

/** Clamp to Excel's limit without splitting a surrogate pair (which would
 *  corrupt the cell and, for some writers, throw). */
export function clampExcelCell(value: string): string {
  if (value.length <= EXCEL_MAX_CELL_LENGTH) return value;
  let cut = EXCEL_MAX_CELL_LENGTH - 1;
  const code = value.charCodeAt(cut - 1);
  if (code >= 0xd800 && code <= 0xdbff) cut -= 1;
  return `${value.slice(0, cut)}…`;
}

export function cellText(value: ExportCell): string {
  if (value == null) return "";
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

/** RFC 4180 CSV with UTF-8 BOM, CRLF rows, formula neutralization; headers
 * are the column keys, never translated labels. */
export function csvDocument<T extends string>(args: {
  rows: ReadonlyArray<Record<T, ExportCell>>;
  columns: readonly T[];
  notice?: string | undefined;
}): string {
  const lines: Array<Array<string | number>> = [
    args.columns.map((col) => col),
    ...args.rows.map((row) => args.columns.map((col) => cellText(row[col]))),
  ];
  if (args.notice) lines.push([args.notice]);
  return `\uFEFF${csvRows(lines, { eol: "\r\n" })}`;
}

/** Project rows onto the selected columns, keeping cell types. */
export function pickColumns<T extends string>(
  rows: ReadonlyArray<Record<T, ExportCell>>,
  cols: readonly T[],
): Array<Record<T, ExportCell>> {
  return rows.map((row) => {
    const picked = {} as Record<T, ExportCell>;
    for (const col of cols) picked[col] = row[col] ?? null;
    return picked;
  });
}

/** One JSON document per export: rows under `data`, context under `meta`. */
export function jsonDocument(args: {
  data: ReadonlyArray<Record<string, ExportCell>>;
  meta: ExportJsonMeta & Record<string, unknown>;
}): string {
  return `${JSON.stringify({ data: args.data, meta: args.meta }, null, 2)}\n`;
}
