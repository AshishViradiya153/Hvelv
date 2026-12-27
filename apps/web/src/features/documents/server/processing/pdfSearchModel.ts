/** Compact tuple-based PDF search index (PDF points, bottom-left origin). */

/** `[x, y, width, height]` */
export type PdfSearchBox = [number, number, number, number];

/** `[text, x, y, width, height, charBoxes?]` — flat `[x, y, width, height, ...]` per character. */
export type PdfSearchWord = [string, number, number, number, number, number[]?];

/** `[text, x, y, width, height, words?]` */
export type PdfSearchLine = [
  string,
  number,
  number,
  number,
  number,
  PdfSearchWord[]?,
];

interface PdfSearchPage {
  pageNumber: number;
  width: number;
  height: number;
  lines: PdfSearchLine[];
}

export interface PdfSearchIndex {
  version: number;
  pageCount: number;
  pages: PdfSearchPage[];
}

export const PDF_SEARCH_INDEX_VERSION = 2;
export const PDF_SEARCH_INDEX_MAX_PAGES = 1000;
export const PDF_SEARCH_MAX_LINE_LENGTH = 20_000;
export const PDF_MAX_LINES = 2000;
export const PDF_MAX_CHARS = 100_000;
export const PDF_SEARCH_INDEX_MAX_CHARS = 1_000_000;

/** NFKC so ligatures/full-width chars match; word boxes stay separate. */
export function normalizeText(value: string): string {
  return value.normalize("NFKC");
}

/** Case folding that also covers full-fold pairs (ß/ss, final sigma). */
export function foldForSearch(value: string): string {
  let folded = "";
  for (let index = 0; index < value.length;) {
    const codePoint = value.codePointAt(index) ?? 0;
    const character = String.fromCodePoint(codePoint);
    const lower = character.toLowerCase();
    folded +=
      lower === "ß" || lower === "ẞ" ? "ss" : lower === "ς" ? "σ" : lower;
    index += character.length;
  }
  return folded;
}

export function unionBoxes(
  boxes: readonly PdfSearchBox[],
): PdfSearchBox | null {
  if (boxes.length === 0) return null;
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const [x, y, width, height] of boxes) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x + width);
    maxY = Math.max(maxY, y + height);
  }
  return [minX, minY, maxX - minX, maxY - minY];
}
