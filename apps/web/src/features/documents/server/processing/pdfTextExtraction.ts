import "server-only";

import type { Page, Quad, Rect } from "mupdf";

import { toError } from "@/lib/utils/async/toError";

import {
  normalizeText,
  PDF_MAX_CHARS,
  PDF_MAX_LINES,
  PDF_SEARCH_MAX_LINE_LENGTH,
  unionBoxes,
  type PdfSearchBox,
  type PdfSearchLine,
  type PdfSearchWord,
} from "./pdfSearchModel";

class SearchLimitReached extends Error {}

export type PdfSearchBudget = { remainingChars: number };

/** Flip a top-left box to the bottom-left frame used by the viewer. */
function toBottomLeft(box: PdfSearchBox, pageHeight: number): PdfSearchBox {
  return [box[0], pageHeight - (box[1] + box[3]), box[2], box[3]];
}

function quadBoxTopLeft(quad: Quad): PdfSearchBox {
  const xs = [quad[0], quad[2], quad[4], quad[6]];
  const ys = [quad[1], quad[3], quad[5], quad[7]];
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return [x, y, Math.max(...xs) - x, Math.max(...ys) - y];
}

function rectBoxTopLeft(rect: Rect): PdfSearchBox {
  return [rect[0], rect[1], rect[2] - rect[0], rect[3] - rect[1]];
}

function toWord(
  text: string,
  box: PdfSearchBox,
  charBoxes?: number[],
): PdfSearchWord {
  return charBoxes
    ? [text, box[0], box[1], box[2], box[3], charBoxes]
    : [text, box[0], box[1], box[2], box[3]];
}

function roundCoord(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Flat per-character `[x, y, width, height]`, or `undefined` if length shifts. */
function toCharBoxes(
  text: string,
  sourceText: string,
  boxes: readonly PdfSearchBox[],
): number[] | undefined {
  const leading = sourceText.length - sourceText.trimStart().length;
  const trimmed = sourceText.trim();
  if (trimmed.length !== boxes.length || text.length !== trimmed.length) {
    return undefined;
  }
  return boxes.slice(leading).flatMap((box) => box.map(roundCoord));
}

/** Extract per-line word boxes; MuPDF Y-down coords are flipped once here. */
export function extractPageSearchLines(
  page: Page,
  pageHeight: number,
  budget?: PdfSearchBudget,
): PdfSearchLine[] {
  const lines: PdfSearchLine[] = [];
  const maxPageChars = Math.min(
    PDF_MAX_CHARS,
    budget?.remainingChars ?? PDF_MAX_CHARS,
  );
  let pageChars = 0;
  let lineBox: PdfSearchBox | null = null;
  let words: PdfSearchWord[] = [];
  let currentText = "";
  let currentBoxes: PdfSearchBox[] = [];

  const flushWord = () => {
    const text = normalizeText(currentText.trim());
    if (text) {
      const box = unionBoxes(currentBoxes);
      if (box) {
        words.push(
          toWord(text, box, toCharBoxes(text, currentText, currentBoxes)),
        );
      }
    }
    currentText = "";
    currentBoxes = [];
  };

  const pushLine = () => {
    flushWord();
    if (words.length > 0) {
      // Trim trailing words to the line cap, keeping text and boxes aligned.
      let length = 0;
      let count = 0;
      for (const word of words) {
        const next = length + (count > 0 ? 1 : 0) + word[0].length;
        if (next > PDF_SEARCH_MAX_LINE_LENGTH) break;
        length = next;
        count += 1;
      }
      const kept = words.slice(0, count);
      if (kept.length > 0) {
        const text = kept.map((word) => word[0]).join(" ");
        const box = lineBox ??
          unionBoxes(
            kept.map((word) => [word[1], word[2], word[3], word[4]]),
          ) ?? [0, 0, 0, 0];
        lines.push([text, box[0], box[1], box[2], box[3], kept]);
      }
    }
    lineBox = null;
    words = [];
  };

  if (maxPageChars <= 0) return lines;

  const structured = page.toStructuredText("preserve-whitespace");
  try {
    structured.walk({
      beginLine: (bbox) => {
        if (lines.length >= PDF_MAX_LINES) {
          throw new SearchLimitReached();
        }
        lineBox = toBottomLeft(rectBoxTopLeft(bbox), pageHeight);
        words = [];
        currentText = "";
        currentBoxes = [];
      },
      onChar: (rune, _origin, _font, _size, quad) => {
        if (pageChars + rune.length > maxPageChars) {
          throw new SearchLimitReached();
        }
        pageChars += rune.length;
        if (budget) budget.remainingChars -= rune.length;
        if (/\s/u.test(rune)) {
          flushWord();
          return;
        }
        const box = toBottomLeft(quadBoxTopLeft(quad), pageHeight);
        for (let i = 0; i < rune.length; i++) currentBoxes.push(box);
        currentText += rune;
      },
      endLine: pushLine,
    });
  } catch (error) {
    if (!(error instanceof SearchLimitReached)) throw toError(error);
  } finally {
    structured.destroy();
  }

  pushLine();

  return lines;
}
