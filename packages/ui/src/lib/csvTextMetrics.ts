let measureCanvasContext: CanvasRenderingContext2D | null = null;

/** Lazily-created shared canvas: per-call cost is `measureText` only. */
export function createTextWidthMeasurer(font: string) {
  let activeFont = "";

  return (text: string) => {
    if (!text) return 0;
    if (typeof document === "undefined") return text.length * 8;

    measureCanvasContext ??= document.createElement("canvas").getContext("2d");
    if (!measureCanvasContext) return text.length * 8;

    if (activeFont !== font) {
      measureCanvasContext.font = font;
      activeFont = font;
    }

    return measureCanvasContext.measureText(text).width;
  };
}

/** An estimate, not real DOM layout - callers cache per row. */
export function computeWrappedLineCount(
  text: string,
  maxWidthPx: number,
  measureText: (value: string) => number,
  maxLines: number,
): number {
  const normalized = text.replace(/\r\n/g, "\n");
  if (normalized.includes("\n")) {
    let total = 0;
    for (const paragraph of normalized.split("\n")) {
      total += wrapSingleParagraph(
        paragraph,
        maxWidthPx,
        measureText,
        maxLines - total,
      );
      if (total >= maxLines) return maxLines;
    }
    return Math.max(1, total);
  }
  return wrapSingleParagraph(text, maxWidthPx, measureText, maxLines);
}

function wrapSingleParagraph(
  text: string,
  maxWidthPx: number,
  measureText: (value: string) => number,
  maxLines: number,
): number {
  const trimmed = text.trim();
  if (!trimmed) return 1;
  if (maxWidthPx <= 0) return 1;

  if (measureText(trimmed) <= maxWidthPx) return 1;

  const tokens = trimmed.split(/\s+/g);
  let lines = 1;
  let lineWidth = 0;
  const spaceWidth = measureText(" ");

  for (const token of tokens) {
    const tokenWidth = measureText(token);
    const nextWidth =
      lineWidth === 0 ? tokenWidth : lineWidth + spaceWidth + tokenWidth;

    if (nextWidth <= maxWidthPx) {
      lineWidth = nextWidth;
      continue;
    }

    lines += 1;
    if (lines >= maxLines) return maxLines;

    if (tokenWidth > maxWidthPx) {
      let wordLineWidth = 0;
      for (let i = 0; i < token.length; i += 1) {
        const ch = token[i] ?? "";
        const chWidth = measureText(ch);
        if (wordLineWidth + chWidth <= maxWidthPx) {
          wordLineWidth += chWidth;
          continue;
        }

        lines += 1;
        if (lines >= maxLines) return maxLines;
        wordLineWidth = chWidth;
      }

      lineWidth = wordLineWidth;
    } else {
      lineWidth = tokenWidth;
    }
  }

  return Math.max(1, lines);
}
