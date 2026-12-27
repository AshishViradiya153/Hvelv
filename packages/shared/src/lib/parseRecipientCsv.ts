import { normalizeEmail, uniqEmails } from "./recipientEmails.js";

export const MAX_CSV_BYTES = 5 * 1024 * 1024;

const EMAIL_TOKEN =
  /[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+/gi;

const HEADER_EXACT =
  /^(e[-_]?mail|email\s*address|email_address|recipient|recipients|to|mail|contact|member|viewer)$/i;

const HEADER_FUZZY = /email|e-mail|recipient|contact/i;

export interface EmailParse {
  emails: string[];
  duplicateCount: number;
  invalidCellCount: number;
  totalRowsScanned: number;
  usedEmailColumn: string | null;
}

export function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function cleanToken(raw: string): string {
  return raw
    .trim()
    .replace(/^[<(["']+/, "")
    .replace(/[>)",.;:!?\]]+$/, "")
    .trim();
}

function extractEmailsFromCell(cell: string): string[] {
  const trimmed = cell.trim();
  if (!trimmed) return [];

  const direct = normalizeEmail(cleanToken(trimmed));
  if (direct) return [direct];

  const matches = trimmed.match(EMAIL_TOKEN);
  if (!matches) return [];

  const out: string[] = [];
  for (const match of matches) {
    const email = normalizeEmail(cleanToken(match));
    if (email) out.push(email);
  }
  return out;
}

const DELIMITERS = [",", ";", "\t"] as const;

export function detectDelimiter(
  text: string,
  candidates: readonly string[] = DELIMITERS,
): string {
  let inQuotes = false;
  let atFieldStart = true;
  const counts = new Map<string, number>();

  for (let i = 0; i < text.length; i += 1) {
    const char = text.charAt(i);
    if (inQuotes) {
      if (char === '"' && text[i + 1] === '"') i += 1;
      else if (char === '"') {
        inQuotes = false;
        atFieldStart = false;
      }
      continue;
    }
    if (char === '"' && atFieldStart) {
      inQuotes = true;
      continue;
    }
    atFieldStart = false;
    if (char === "\n" || char === "\r") break;
    if (candidates.includes(char)) {
      counts.set(char, (counts.get(char) ?? 0) + 1);
      atFieldStart = true;
    }
  }

  let best = ",";
  let bestCount = 0;
  for (const delimiter of candidates) {
    const count = counts.get(delimiter) ?? 0;
    if (count > bestCount) {
      best = delimiter;
      bestCount = count;
    }
  }
  return best;
}

export function parseCsvRows(
  text: string,
  delimiter: string = detectDelimiter(text),
): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text.charAt(i);

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    // Quote opens a quoted field only at field start; mid-field is literal.
    if (char === '"' && field === "") {
      inQuotes = true;
      continue;
    }

    if (char === delimiter) {
      row.push(field);
      field = "";
      continue;
    }

    if (char === "\n") {
      row.push(field);
      field = "";
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      continue;
    }

    if (char === "\r") {
      if (text[i + 1] === "\n") i += 1;
      row.push(field);
      field = "";
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      continue;
    }

    field += char;
  }

  row.push(field);
  if (row.some((cell) => cell.trim())) rows.push(row);

  return rows;
}

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function findEmailColumn(headers: string[]): {
  index: number | null;
  label: string | null;
} {
  for (let i = 0; i < headers.length; i += 1) {
    const header = normalizeHeader(headers[i] ?? "");
    if (HEADER_EXACT.test(header)) {
      return { index: i, label: headers[i]?.trim() ?? null };
    }
  }

  for (let i = 0; i < headers.length; i += 1) {
    const header = headers[i]?.trim() ?? "";
    if (HEADER_FUZZY.test(header)) {
      return { index: i, label: header };
    }
  }

  return { index: null, label: null };
}

function isHeaderRow(row: string[]): boolean {
  if (row.length === 0) return false;
  if (row.some((cell) => extractEmailsFromCell(cell).length > 0)) return false;

  const cells = row.map((cell) => normalizeHeader(cell));
  if (cells.some((cell) => HEADER_EXACT.test(cell))) return true;

  return cells.some(
    (cell) =>
      HEADER_FUZZY.test(cell) ||
      /^(name|first|last|company|organization|title|phone|status)$/i.test(cell),
  );
}

function isCsvText(text: string): boolean {
  const trimmed = stripBom(text).trim();
  if (!trimmed) return false;

  const firstLine = trimmed.split(/\r?\n/, 1)[0] ?? "";
  if (/[,;\t]/.test(firstLine)) return true;

  return trimmed.includes('"') && /[\r\n]/.test(trimmed);
}

function collectEmails(
  rows: string[][],
  emailColumnIndex: number | null,
): { emails: string[]; duplicateCount: number; invalidCellCount: number } {
  const seen = new Set<string>();
  const emails: string[] = [];
  let duplicateCount = 0;
  let invalidCellCount = 0;

  for (const row of rows) {
    const cells =
      emailColumnIndex === null ? row : [row[emailColumnIndex] ?? ""];

    for (const cell of cells) {
      const trimmed = cell.trim();
      if (!trimmed) continue;

      const extracted = extractEmailsFromCell(trimmed);
      if (extracted.length === 0) {
        if (emailColumnIndex !== null || row.length === 1)
          invalidCellCount += 1;
        continue;
      }

      for (const email of extracted) {
        if (seen.has(email)) {
          duplicateCount += 1;
          continue;
        }
        seen.add(email);
        emails.push(email);
      }
    }
  }

  return { emails, duplicateCount, invalidCellCount };
}

export function parseEmailsCsv(text: string): EmailParse {
  const trimmed = stripBom(text).trim();
  const empty: EmailParse = {
    emails: [],
    duplicateCount: 0,
    invalidCellCount: 0,
    totalRowsScanned: 0,
    usedEmailColumn: null,
  };

  if (!trimmed) return empty;

  const rows = parseCsvRows(trimmed);
  const [firstRow] = rows;
  if (!firstRow) return empty;

  let dataRows = rows;
  let emailColumnIndex: number | null = null;
  let usedEmailColumn: string | null = null;

  if (isHeaderRow(firstRow)) {
    const match = findEmailColumn(firstRow);
    emailColumnIndex = match.index;
    usedEmailColumn = match.label;
    dataRows = rows.slice(1);
  } else if (firstRow.length === 1) {
    emailColumnIndex = 0;
  }

  const { emails, duplicateCount, invalidCellCount } = collectEmails(
    dataRows,
    emailColumnIndex,
  );

  return {
    emails: uniqEmails(emails),
    duplicateCount,
    invalidCellCount,
    totalRowsScanned: dataRows.length,
    usedEmailColumn,
  };
}

export function parseEmailsText(text: string): string[] {
  const trimmed = stripBom(text).trim();
  if (!trimmed) return [];

  if (isCsvText(trimmed)) {
    return parseEmailsCsv(trimmed).emails;
  }

  const emails: string[] = [];
  for (const line of trimmed.split(/\r?\n/)) {
    for (const part of line.split(/[,;\s]+/)) {
      const email = normalizeEmail(cleanToken(part));
      if (email) emails.push(email);
    }
  }

  return uniqEmails(emails);
}
