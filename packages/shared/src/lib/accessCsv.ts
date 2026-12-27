import { cleanAccessToken, normalizeAccessEntry } from "./accessList.js";
import { MAX_CSV_BYTES, parseCsvRows, stripBom } from "./parseRecipientCsv.js";

/** Hard cap for access-list CSV imports; large files are almost always mistakes. */
export const MAX_ACCESS_CSV_BYTES = MAX_CSV_BYTES;

export interface AccessCsvParse {
  /** Unique, normalized entries in file order (emails + `@domain` entries). */
  items: string[];
  emails: string[];
  domains: string[];
  /** Valid entries that appeared more than once across the file. */
  duplicateCount: number;
  /** Non-empty cells in rows that yielded no valid entry (bad lines). */
  invalidCount: number;
  /** Data rows scanned (header row excluded). */
  totalRowsScanned: number;
}

const ACCESS_HEADER =
  /^(e[-_]?mail|email\s*address|email_address|domain|domains|domain\s*name|recipient|recipients|contact|contacts|name|full\s*name|member|members|viewer|viewers|user|users)$/i;

function extractAccessFromCell(cell: string): string[] {
  if (!cell) return [];

  const out: string[] = [];
  for (const rawToken of cell.split(/[\s,;]+/)) {
    const token = cleanAccessToken(rawToken);
    if (!token) continue;
    const normalized = normalizeAccessEntry(token);
    if (normalized) out.push(normalized);
  }
  return out;
}

function isAccessHeaderRow(row: string[]): boolean {
  if (row.length === 0) return false;
  const cells = row.map((cell) => cell.trim());
  if (cells.some((cell) => extractAccessFromCell(cell).length > 0))
    return false;
  return cells.some((cell) => ACCESS_HEADER.test(cell));
}

export function parseAccessCsv(text: string): AccessCsvParse {
  const empty: AccessCsvParse = {
    items: [],
    emails: [],
    domains: [],
    duplicateCount: 0,
    invalidCount: 0,
    totalRowsScanned: 0,
  };

  const trimmed = stripBom(text).trim();
  if (!trimmed) return empty;

  const rows = parseCsvRows(trimmed);
  const [firstRow] = rows;
  if (!firstRow) return empty;

  const dataRows = isAccessHeaderRow(firstRow) ? rows.slice(1) : rows;

  const seen = new Set<string>();
  const items: string[] = [];
  const emails: string[] = [];
  const domains: string[] = [];
  let duplicateCount = 0;
  let invalidCount = 0;

  for (const row of dataRows) {
    const cells = row.map((cell) => cell.trim());
    let rowHadValid = false;

    for (const cell of cells) {
      if (!cell) continue;
      const extracted = extractAccessFromCell(cell);
      if (extracted.length === 0) continue;
      rowHadValid = true;

      for (const item of extracted) {
        if (seen.has(item)) {
          duplicateCount += 1;
          continue;
        }
        seen.add(item);
        items.push(item);
        if (item.startsWith("@")) domains.push(item);
        else emails.push(item);
      }
    }

    if (!rowHadValid) {
      invalidCount += cells.filter((cell) => cell !== "").length;
    }
  }

  return {
    items,
    emails,
    domains,
    duplicateCount,
    invalidCount,
    totalRowsScanned: dataRows.length,
  };
}
