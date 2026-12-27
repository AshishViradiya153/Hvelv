import "server-only";

import type { PdfSearchBBox, PdfSearchMatch } from "@/lib/pdf/searchTypes";

import {
  foldForSearch,
  normalizeText,
  unionBoxes,
  type PdfSearchBox,
  type PdfSearchIndex,
  type PdfSearchLine,
  type PdfSearchWord,
} from "./pdfSearchModel";

const MAX_FULL_LINE_LENGTH = 500;

const HAS_UPPER_RE = /[A-Z]/;
const STARTS_WITH_NUMBER_RE = /^\d+[.)]\s/;
const TITLE_CASE_RE = /^[A-Z][a-z]+/;

function headingScore(candidate: string, queryLower: string): number {
  const value = candidate.trim();
  if (!value) return 0;
  if (foldForSearch(value).includes(queryLower)) return 0;

  const wordCount = value.split(/\s+/).length;
  const isShort = value.length < 80;
  const isShortPhrase = wordCount < 15;
  const isAllCaps =
    value === value.toUpperCase() &&
    HAS_UPPER_RE.test(value) &&
    value.length < 60;
  const hasTitleCase = TITLE_CASE_RE.test(value) && wordCount < 10;

  let score = 0;
  if (isShort) score += 2;
  if (value.endsWith(":")) score += 3;
  if (isShortPhrase) score += 2;
  if (isAllCaps) score += 3;
  if (STARTS_WITH_NUMBER_RE.test(value)) score += 2;
  if (hasTitleCase) score += 1;
  return score;
}

function findHeading(
  lines: readonly PdfSearchLine[],
  lineIndex: number,
  queryLower: string,
): string | undefined {
  let best: string | undefined;
  let bestScore = 3;
  for (let i = lineIndex - 1; i >= Math.max(0, lineIndex - 10); i--) {
    const candidate = lines[i]?.[0];
    if (!candidate) continue;
    const score = headingScore(candidate, queryLower);
    if (score >= 4 && score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  return best;
}

function toBBox(box: PdfSearchBox): PdfSearchBBox {
  return { x: box[0], y: box[1], width: box[2], height: box[3] };
}

/** Box for the [start, end) characters of a word; interpolates if glyph data is missing. */
function boxForWordRange(
  word: PdfSearchWord,
  localStart: number,
  localEnd: number,
): PdfSearchBox {
  const text = word[0];
  const length = text.length;
  const start = Math.max(0, Math.min(localStart, length));
  const end = Math.max(start, Math.min(localEnd, length));
  if (end <= start) return [word[1], word[2], 0, word[4]];

  const charBoxes = word[5];
  if (charBoxes?.length === length * 4) {
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (let i = start; i < end; i++) {
      const x = charBoxes[i * 4];
      const y = charBoxes[i * 4 + 1];
      const width = charBoxes[i * 4 + 2];
      const height = charBoxes[i * 4 + 3];
      if (
        x === undefined ||
        y === undefined ||
        width === undefined ||
        height === undefined ||
        !Number.isFinite(x) ||
        !Number.isFinite(y) ||
        !Number.isFinite(width) ||
        !Number.isFinite(height)
      ) {
        continue;
      }
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x + width);
      maxY = Math.max(maxY, y + height);
    }
    if (minX <= maxX && minY <= maxY) {
      return [minX, minY, maxX - minX, maxY - minY];
    }
  }

  // Interpolate when glyph data is missing or normalization shifts the length.
  const ratio = length > 0 ? word[3] / length : 0;
  return [
    word[1] + start * ratio,
    word[2],
    Math.max(0, (end - start) * ratio),
    word[4],
  ];
}

/** Union of the glyph boxes overlapping [start, start + length) in the line. */
function boxForRange(
  line: PdfSearchLine,
  start: number,
  length: number,
): PdfSearchBBox {
  const text = line[0];
  const lineBox: PdfSearchBox = [line[1], line[2], line[3], line[4]];
  const end = start + length;
  const words = line[5];

  if (!words || words.length === 0) {
    if (text.length === 0) return toBBox(lineBox);
    return toBBox(
      boxForWordRange(
        [text, lineBox[0], lineBox[1], lineBox[2], lineBox[3]],
        start,
        end,
      ),
    );
  }

  const boxes: PdfSearchBox[] = [];
  let cursor = 0;
  for (const word of words) {
    const wordText = word[0];
    const wordStart = cursor;
    const wordEnd = wordStart + wordText.length;

    if (wordEnd > start && wordStart < end) {
      const localStart = Math.max(start, wordStart) - wordStart;
      const localEnd = Math.min(end, wordEnd) - wordStart;
      boxes.push(boxForWordRange(word, localStart, localEnd));
    }

    if (wordStart >= end) break;
    cursor = wordEnd + 1; // single space between words
  }

  return toBBox(unionBoxes(boxes) ?? lineBox);
}

function clampFullLine(
  text: string,
  matchStart: number,
  matchLength: number,
): string {
  if (text.length <= MAX_FULL_LINE_LENGTH) return text;
  const context = Math.max(0, MAX_FULL_LINE_LENGTH - matchLength) / 2;
  const start = Math.max(0, matchStart - context);
  const end = Math.min(text.length, matchStart + matchLength + context);
  return `${start > 0 ? "..." : ""}${text.slice(start, end)}${end < text.length ? "..." : ""}`;
}

/** Case-insensitive search; regex keeps Unicode case-folding from shifting bboxes. */
interface PreparedLine {
  folded: string;
  offsets: Uint32Array;
}

const preparedLinesByIndex = new WeakMap<PdfSearchIndex, PreparedLine[][]>();

function getPreparedLines(index: PdfSearchIndex): PreparedLine[][] {
  const cached = preparedLinesByIndex.get(index);
  if (cached) return cached;

  const prepared = index.pages.map((page) =>
    page.lines.map((line) => {
      const text = line[0];
      let folded = "";
      const offsets: number[] = [];
      for (let cursor = 0; cursor < text.length;) {
        const codePoint = text.codePointAt(cursor) ?? 0;
        const character = String.fromCodePoint(codePoint);
        const piece = foldForSearch(character);
        for (let part = 0; part < piece.length; part++) offsets.push(cursor);
        folded += piece;
        cursor += character.length;
      }
      return { folded, offsets: Uint32Array.from(offsets) };
    }),
  );
  preparedLinesByIndex.set(index, prepared);
  return prepared;
}

export function searchPdfIndex(
  index: PdfSearchIndex,
  rawQuery: string,
  options?: { maxResults?: number | undefined },
): PdfSearchMatch[] {
  const query = normalizeText(rawQuery.trim());
  if (!query) return [];

  const maxResults = Math.max(1, options?.maxResults ?? 200);
  const queryFolded = foldForSearch(query);
  if (!queryFolded) return [];

  const matchedLines = getPreparedLines(index);
  const matches: PdfSearchMatch[] = [];

  for (let pageIndex = 0; pageIndex < index.pages.length; pageIndex++) {
    const page = index.pages[pageIndex];
    if (!page) continue;
    const lines = page.lines;
    const prepared = matchedLines[pageIndex];
    if (!prepared) continue;

    for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
      const line = lines[lineIndex];
      const folded = prepared[lineIndex];
      if (!line || !folded || folded.folded.length < queryFolded.length) {
        continue;
      }

      const text = line[0];
      let heading: string | undefined;
      let headingResolved = false;
      let from = 0;
      let position = folded.folded.indexOf(queryFolded, from);

      while (position !== -1) {
        const start = folded.offsets[position] ?? position;
        const lastOffset = folded.offsets[position + queryFolded.length - 1];
        // offsets hold start indexes; the last matched code point may span
        // 2 UTF-16 units (astral), so end = start + its full length.
        const matchedLength =
          lastOffset === undefined
            ? text.length - start
            : lastOffset +
              ((text.codePointAt(lastOffset) ?? 0) > 0xffff ? 2 : 1) -
              start;

        if (!headingResolved) {
          heading = findHeading(lines, lineIndex, queryFolded);
          headingResolved = true;
        }

        matches.push({
          pageNumber: page.pageNumber,
          text: text.slice(start, start + matchedLength),
          fullLine: clampFullLine(text, start, matchedLength),
          heading,
          bbox: boxForRange(line, start, matchedLength),
        });

        if (matches.length >= maxResults) {
          return sortMatches(matches);
        }

        from = position + queryFolded.length;
        position = folded.folded.indexOf(queryFolded, from);
      }
    }
  }

  return sortMatches(matches);
}

/** Reading order: page asc, then top-down (PDF y is up), then left-to-right. */
function sortMatches(matches: PdfSearchMatch[]): PdfSearchMatch[] {
  return matches.sort((a, b) => {
    if (a.pageNumber !== b.pageNumber) return a.pageNumber - b.pageNumber;
    const dy = b.bbox.y - a.bbox.y;
    if (dy !== 0) return dy;
    return a.bbox.x - b.bbox.x;
  });
}
