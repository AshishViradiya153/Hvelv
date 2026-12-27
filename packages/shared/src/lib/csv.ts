const LEADING_TRIVIA = /^[\s\u0085\uFEFF\u2028\u2029]*/u;
const FORMULA_START = /^[=+\-@]/u;
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/u;

export function escapeCsvFormula(value: string): string {
  const significant = value.replace(LEADING_TRIVIA, "");
  if (!FORMULA_START.test(significant)) return value;
  if (significant === value && PLAIN_NUMBER.test(value)) return value;
  return `'${value}`;
}

export function escapeCsvField(value: string): string {
  const safe = escapeCsvFormula(value);
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/** One CSV document from stringified cells: the single quoting/joining rule
 *  every writer shares. Line ending and BOM stay the caller's choice. */
export function csvRows(
  rows: ReadonlyArray<ReadonlyArray<string | number>>,
  options?: { eol?: "\n" | "\r\n" | undefined },
): string {
  const eol = options?.eol ?? "\n";
  return rows
    .map((row) => row.map((cell) => escapeCsvField(String(cell))).join(","))
    .join(eol);
}
