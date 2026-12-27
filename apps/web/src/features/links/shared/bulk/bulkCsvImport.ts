import {
  MAX_BULK_LINK_ROWS,
  parseLinkCsv,
  type BulkLinkCsvRow,
} from "@hvelv/shared/lib/parseLinkCsv";
import { MAX_CSV_BYTES } from "@hvelv/shared/lib/parseRecipientCsv";

export type CsvImport =
  | {
      kind: "success";
      rows: BulkLinkCsvRow[];
      mappedColumnCount: number;
      rowCount: number;
      ignoredColumnCount: number;
      truncated: boolean;
      hasPasswords: boolean;
    }
  | { kind: "too_large"; maxMb: number }
  | { kind: "not_csv" }
  | { kind: "no_rows" };

function isCsvFile(file: File): boolean {
  return (
    file.name.toLowerCase().endsWith(".csv") ||
    file.type === "text/csv" ||
    file.type === "application/vnd.ms-excel"
  );
}

export async function readBulkLinkCsvFile(file: File): Promise<CsvImport> {
  const maxMb = Math.round(MAX_CSV_BYTES / (1024 * 1024));

  if (file.size > MAX_CSV_BYTES) {
    return { kind: "too_large", maxMb };
  }

  if (!isCsvFile(file)) {
    return { kind: "not_csv" };
  }

  const parsed = parseLinkCsv(await file.text());
  if (parsed.rows.length === 0) {
    return { kind: "no_rows" };
  }

  return {
    kind: "success",
    rows: parsed.rows,
    mappedColumnCount: parsed.mappedColumns.length,
    rowCount: parsed.rows.length,
    ignoredColumnCount: parsed.ignoredColumns.length,
    truncated: parsed.truncated,
    hasPasswords: parsed.rows.some((row) => row.password.trim()),
  };
}

export { MAX_BULK_LINK_ROWS };
