import {
  detectDelimiter,
  parseCsvRows,
  stripBom,
} from "@hvelv/shared/lib/parseRecipientCsv";

export interface DelimitedParse {
  headers: string[];
  rows: string[][];
  error: string | null;
}

const DELIMITERS_TO_GUESS = [",", "\t", ";", "|"] as const;

export function delimiterForFileName(fileName?: string): string | undefined {
  if (fileName?.toLowerCase().endsWith(".tsv")) return "\t";
  return undefined;
}

function normalizeHeaderTitle(header: string, index: number): string {
  const trimmed = header.trim();
  return trimmed.length > 0 ? trimmed : `Column ${index + 1}`;
}

export function parseDelimitedText(
  text: string,
  delimiter?: string,
): DelimitedParse {
  const clean = stripBom(text);
  const resolved = delimiter ?? detectDelimiter(clean, DELIMITERS_TO_GUESS);
  const [headerRow, ...dataRows] = parseCsvRows(clean, resolved);
  if (!headerRow) {
    return { headers: [], rows: [], error: null };
  }

  const baseHeaders = headerRow.map((header, index) =>
    normalizeHeaderTitle(header, index),
  );
  const extraColumnCount = dataRows.reduce(
    (maxCount, row) => Math.max(maxCount, row.length - baseHeaders.length),
    0,
  );
  const headers = [
    ...baseHeaders,
    ...Array.from(
      { length: extraColumnCount },
      (_, index) => `Extra ${index + 1}`,
    ),
  ];
  const rows = dataRows.map((row) => {
    const padded = row.slice(0, baseHeaders.length);
    while (padded.length < baseHeaders.length) padded.push("");
    const extras = row.slice(baseHeaders.length);
    while (extras.length < extraColumnCount) extras.push("");
    return [...padded, ...extras];
  });

  return { headers, rows, error: null };
}
