import { valueToText } from "@/lib/utils/text/format";

/** Canonical header key: BOM-free, trimmed, lowercased, separators collapsed. */
export function normalizeSheetHeader(value: string): string {
  return value
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
}

/** A row cell as trimmed text; objects become their JSON, never "[object Object]". */
export function sheetCellText(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && !Number.isFinite(value)) return "";
  return valueToText(value).trim();
}

/** First header matching any candidate, compared by canonical header key. */
export function findSheetColumn(
  headers: readonly string[],
  candidates: readonly string[],
): string | undefined {
  const byHeader = new Map(
    headers.map((header) => [normalizeSheetHeader(header), header]),
  );
  for (const candidate of candidates) {
    const match = byHeader.get(normalizeSheetHeader(candidate));
    if (match) return match;
  }
  return undefined;
}
