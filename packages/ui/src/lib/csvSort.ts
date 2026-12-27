type SortDir = "asc" | "desc";
export type SortState = { col: number; dir: SortDir };

type SortEntry = { index: number; key: CellKey };

type CellKey =
  | { kind: "empty" }
  | { kind: "num"; value: number }
  | { kind: "text"; value: string };

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

const NUM_CHARS = /^[-+]?.[\d,.eE+%\s$€£]+$/;

/** Only unambiguous date shapes; `Date.parse("10/5")` means October 5th, so ratios would sort as dates. */
const SLASH_DATE = /^\d{1,2}\/\d{1,2}\/\d{2,4}$/;
const ISO_DATE =
  /^\d{4}-\d{1,2}-\d{1,2}(?:[T ]\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/i;
const MONTH_NAME_DATE =
  /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:,\s*\d{2,4})?$/i;
const TIME_OF_DAY = /^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*([ap]m))?$/i;

function parseCellNumber(raw: string) {
  const text = raw.trim();
  if (!text) return null;

  const isPct = text.endsWith("%");
  const core = (isPct ? text.slice(0, -1) : text).trim();
  if (!NUM_CHARS.test(core)) return null;

  const commaOk =
    !/,/.test(core) ||
    /^(?:[$€£]\s*)?.[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(core);
  if (!commaOk) return null;

  const stripped = core.replace(/[$€£,\s]/g, "");
  if (!stripped) return null;

  const n = Number(stripped);
  if (!Number.isFinite(n)) return null;
  return isPct ? n / 100 : n;
}

function parseDate(raw: string): number | null {
  const text = raw.trim();
  if (!text) return null;

  const looksLikeDate =
    SLASH_DATE.test(text) || ISO_DATE.test(text) || MONTH_NAME_DATE.test(text);
  if (!looksLikeDate) return null;

  const time = Date.parse(text);
  return Number.isNaN(time) ? null : time;
}

function parseTime(raw: string): number | null {
  const match = TIME_OF_DAY.exec(raw.trim());
  if (!match) return null;

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = match[3] ? Number(match[3]) : 0;
  const meridian = match[4]?.toLowerCase();

  if (hours > 23 || minutes > 59 || seconds > 59) return null;

  if (meridian === "am" && hours === 12) hours = 0;
  if (meridian === "pm" && hours < 12) hours += 12;

  return hours * 3600 + minutes * 60 + seconds;
}

export function cellKey(raw: string): CellKey {
  const text = raw.trim();
  if (!text) return { kind: "empty" };

  const num = parseCellNumber(text);
  if (num !== null) return { kind: "num", value: num };

  const time = parseDate(text);
  if (time !== null) return { kind: "num", value: time };

  const parsedTime = parseTime(text);
  if (parsedTime !== null) return { kind: "num", value: parsedTime };

  return { kind: "text", value: text };
}

function cmpKeys(a: CellKey, b: CellKey) {
  if (a.kind === "empty" && b.kind === "empty") return 0;
  if (a.kind === "empty") return 1;
  if (b.kind === "empty") return -1;

  if (a.kind === "num" && b.kind === "text") return -1;
  if (a.kind === "text" && b.kind === "num") return 1;

  if (a.kind === "num" && b.kind === "num") {
    if (a.value === b.value) return 0;
    return a.value < b.value ? -1 : 1;
  }

  const sa = a.kind === "text" ? a.value : String(a.value);
  const sb = b.kind === "text" ? b.value : String(b.value);
  return collator.compare(sa, sb);
}

export function identityOrder(count: number) {
  return Array.from({ length: count }, (_, index) => index);
}

/** Index permutation only - `rows` is never copied or mutated. */
export function sortRowOrder(rows: string[][], sort: SortState) {
  const { col, dir } = sort;
  const sign = dir === "asc" ? 1 : -1;

  const entries: SortEntry[] = rows.map((row, index) => ({
    index,
    key: cellKey(row[col] ?? ""),
  }));

  entries.sort((a, b) => {
    // Empty cells stay at the end regardless of direction.
    if (a.key.kind === "empty" && b.key.kind !== "empty") return 1;
    if (b.key.kind === "empty" && a.key.kind !== "empty") return -1;
    const cmp = cmpKeys(a.key, b.key);
    if (cmp === 0) return a.index - b.index;
    return cmp * sign;
  });

  return entries.map((entry) => entry.index);
}

export function nextSort(
  prev: SortState | null,
  col: number,
): SortState | null {
  if (prev?.col !== col) return { col, dir: "asc" };
  if (prev.dir === "asc") return { col, dir: "desc" };
  return null;
}

export function sortHeaderTitle(
  title: string,
  col: number,
  sort: SortState | null,
) {
  if (!sort || sort.col !== col) return title;
  return `${title} ${sort.dir === "asc" ? "↑" : "↓"}`;
}
