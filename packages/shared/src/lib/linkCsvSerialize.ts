import { csvRows } from "./csv.js";
import {
  BULK_LINK_CSV_COLUMNS,
  type BulkLinkCsvColumn,
  type BulkLinkCsvRow,
} from "./parseLinkCsv.js";

export function rowsToCsv(
  rows: BulkLinkCsvRow[],
  columns: readonly BulkLinkCsvColumn[] = BULK_LINK_CSV_COLUMNS,
): string {
  return csvRows([
    columns,
    ...rows.map((row) => columns.map((col) => row[col])),
  ]);
}

export function buildResultsCsv(
  rows: Array<{
    name: string;
    recipient: string;
    linkUrl: string;
    linkId: string;
    status: string;
  }>,
): string {
  const header = ["name", "recipient", "link_url", "link_id", "status"];
  return csvRows([
    header,
    ...rows.map((r) => [r.name, r.recipient, r.linkUrl, r.linkId, r.status]),
  ]);
}
