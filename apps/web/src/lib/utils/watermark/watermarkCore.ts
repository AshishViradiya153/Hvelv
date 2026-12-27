import "server-only";

import { Standard14Font, StandardFonts } from "@libpdf/core";

import { escapeRegExp } from "@/lib/utils/regex";

const WIN_ANSI_REPLACEMENTS: Readonly<Record<string, string>> = {
  İ: "I",
  ı: "i",
  ğ: "g",
  Ğ: "G",
  ü: "u",
  Ü: "U",
  ş: "s",
  Ş: "S",
  ç: "c",
  Ç: "C",
  ö: "o",
  Ö: "O",
  ß: "ss",
  ä: "a",
  Ä: "A",
  ë: "e",
  Ë: "E",
  à: "a",
  À: "A",
  é: "e",
  É: "E",
  è: "e",
  È: "E",
  ê: "e",
  Ê: "E",
  ù: "u",
  Ù: "U",
  ô: "o",
  Ô: "O",
  ñ: "n",
  Ñ: "N",
  á: "a",
  Á: "A",
  í: "i",
  Í: "I",
  ó: "o",
  Ó: "O",
  ú: "u",
  Ú: "U",
  "€": "EUR",
  "£": "GBP",
  "¥": "JPY",
  "©": "(c)",
  "®": "(R)",
  "™": "TM",
  "…": "...",
  "–": "-",
  "\u2014": "-",
  "\u201C": '"',
  "\u201D": '"',
  "\u2018": "'",
  "\u2019": "'",
  "•": "*",
};

const WIN_ANSI_REPLACEMENT_RE = new RegExp(
  `[${Object.keys(WIN_ANSI_REPLACEMENTS).map(escapeRegExp).join("")}]`,
  "g",
);

export function sanitizeTextForWinAnsi(text: string): string {
  let sanitized = text.replace(
    WIN_ANSI_REPLACEMENT_RE,
    (match) => WIN_ANSI_REPLACEMENTS[match] ?? match,
  );

  // Drop anything outside WinAnsi / Latin-1.
  sanitized = sanitized.replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
  return sanitized;
}

export function isWinAnsiEncodable(text: string): boolean {
  return sanitizeTextForWinAnsi(text) === text;
}

export function getEffectiveFontSize(
  minDimension: number,
  fontSize: number,
): number {
  return minDimension * (fontSize / 1000);
}

function getFontMetrics(
  font: {
    descriptor?:
      | {
          ascent?: number | undefined;
          descent?: number | undefined;
        }
      | null
      | undefined;
    widthOfTextAtSize?: ((text: string, size: number) => number) | undefined;
    getTextWidth?: ((text: string, size: number) => number) | undefined;
  },
  fontSize: number,
): { ascent: number; descent: number } {
  const desc = font.descriptor;
  if (desc?.ascent && desc.descent) {
    return {
      ascent: (desc.ascent * fontSize) / 1000,
      descent: (Math.abs(desc.descent) * fontSize) / 1000,
    };
  }

  // Helvetica metrics fallback.
  return {
    ascent: fontSize * 0.718,
    descent: fontSize * 0.207,
  };
}

function measureTextWidth(
  font: {
    widthOfTextAtSize?: ((text: string, size: number) => number) | undefined;
    getTextWidth?: ((text: string, size: number) => number) | undefined;
  },
  text: string,
  fontSize: number,
): number {
  if (font.widthOfTextAtSize) {
    try {
      return font.widthOfTextAtSize(text, fontSize);
    } catch {
      // fall through to heuristic
    }
  }
  if (font.getTextWidth) {
    try {
      return font.getTextWidth(text, fontSize);
    } catch {
      // fall through to heuristic
    }
  }
  return text.length * fontSize * 0.6;
}

export function createStandardHelvetica() {
  return Standard14Font.of(StandardFonts.Helvetica);
}

/** Baseline [x, y] in PDF coords (y-up, x = left edge of text). */
function getPositionCoordinates(
  position: string,
  width: number,
  height: number,
  textWidth: number,
  textAscent: number,
  textDescent: number,
  fontSize: number,
): [number, number] {
  let x: number;
  let y: number;

  switch (position) {
    case "top-left":
      x = fontSize / 2;
      y = height - fontSize - textAscent + textDescent;
      break;
    case "top-center":
      x = width / 2 - textWidth / 2;
      y = height - fontSize - textAscent + textDescent;
      break;
    case "top-right":
      x = width - fontSize / 2 - textWidth;
      y = height - fontSize - textAscent + textDescent;
      break;
    case "center-left":
      x = fontSize / 2;
      y = height / 2 - (textAscent - textDescent) / 2;
      break;
    case "center":
      x = width / 2 - textWidth / 2;
      y = height / 2 - (textAscent - textDescent) / 2;
      break;
    case "center-right":
      x = width - fontSize / 2 - textWidth;
      y = height / 2 - (textAscent - textDescent) / 2;
      break;
    case "bottom-left":
      x = fontSize / 2;
      y = fontSize + textDescent;
      break;
    case "bottom-center":
      x = width / 2 - textWidth / 2;
      y = fontSize + textDescent;
      break;
    case "bottom-right":
      x = width - fontSize / 2 - textWidth;
      y = fontSize + textDescent;
      break;
    default:
      x = width / 2 - textWidth / 2;
      y = height / 2 - (textAscent - textDescent) / 2;
  }

  return [x, y];
}

function adjustForRotation(
  x: number,
  y: number,
  textWidth: number,
  textAscent: number,
  textDescent: number,
  rotationDeg: number,
): { x: number; y: number } {
  if (rotationDeg === 0) return { x, y };

  const theta = (rotationDeg * Math.PI) / 180;
  const textHeight = textAscent + textDescent;

  const rotW =
    Math.abs(textWidth * Math.cos(theta)) +
    Math.abs(textHeight * Math.sin(theta));

  const rotH =
    Math.abs(textWidth * Math.sin(theta)) +
    Math.abs(textHeight * Math.cos(theta));

  const dx = (rotW - textWidth) / 2;
  const dy = (rotH - textHeight) / 2;

  return {
    x: x - dx,
    y: y - dy,
  };
}

const TILE_SPACING_MULTIPLIER = 1.35;
const TILE_ROW_HEIGHT_MULTIPLIER = 3.2;

interface TilePosition {
  /** X where the text baseline starts (PDF coords, left-anchored). */
  x: number;
  /** Y of the text baseline (PDF coords, y-up). */
  y: number;
}

function computeTiledPositions(options: {
  width: number;
  height: number;
  textWidth: number;
  textAscent: number;
  textDescent: number;
  fontSize: number;
  rotation: number;
}): TilePosition[] {
  const {
    width,
    height,
    textWidth,
    textAscent,
    textDescent,
    fontSize,
    rotation,
  } = options;

  const textHeight = textAscent + textDescent;
  let patternWidth = Math.max(
    textWidth * TILE_SPACING_MULTIPLIER,
    fontSize * 4,
  );
  let patternHeight = Math.max(
    textHeight * TILE_ROW_HEIGHT_MULTIPLIER,
    fontSize * TILE_ROW_HEIGHT_MULTIPLIER,
  );

  const MAX_TILES = 400;
  let maxTilesPerRow = Math.ceil(width / patternWidth) + 3;
  let maxTilesPerColumn = Math.ceil(height / patternHeight) + 3;
  const estimatedTotal = maxTilesPerRow * maxTilesPerColumn;
  if (estimatedTotal > MAX_TILES) {
    const scale = Math.sqrt(estimatedTotal / MAX_TILES);
    patternWidth *= scale;
    patternHeight *= scale;
    maxTilesPerRow = Math.ceil(width / patternWidth) + 3;
    maxTilesPerColumn = Math.ceil(height / patternHeight) + 3;
  }

  const rotationRad = (rotation * Math.PI) / 180;
  const cosRotation = Math.abs(Math.cos(rotationRad));
  const sinRotation = Math.abs(Math.sin(rotationRad));
  const rotatedWidth = textWidth * cosRotation + textHeight * sinRotation;
  const rotatedHeight = textWidth * sinRotation + textHeight * cosRotation;
  const rotationMargin = Math.max(rotatedWidth, rotatedHeight) * 1.5;

  // Inset so edges are covered without a bare margin strip.
  const marginX = Math.max(fontSize * 0.5, width * 0.02);
  const marginY = Math.max(fontSize * 0.5, height * 0.02);

  // First cell center at (marginX, height - marginY); overscan by one cell.
  const originCenterX = marginX;
  const originCenterY = height - marginY;

  const positions: TilePosition[] = [];

  for (let i = -1; i < maxTilesPerRow; i++) {
    for (let j = -1; j < maxTilesPerColumn; j++) {
      const cellCenterX = originCenterX + i * patternWidth;
      const cellCenterY = originCenterY - j * patternHeight;

      // Left-anchored baseline whose glyph box is centered on the cell.
      const x = cellCenterX - textWidth / 2;
      const y = cellCenterY - (textAscent - textDescent) / 2;

      if (
        x + textWidth >= -rotationMargin &&
        x <= width + rotationMargin &&
        y + textAscent >= -rotationMargin &&
        y - textDescent <= height + rotationMargin
      ) {
        positions.push({ x, y });
      }
    }
  }

  return positions;
}

export interface WatermarkMetrics {
  textWidth: number;
  textAscent: number;
  textDescent: number;
}

export function measureWatermark(
  font: {
    descriptor?:
      | { ascent?: number | undefined; descent?: number | undefined }
      | null
      | undefined;
    widthOfTextAtSize?: ((text: string, size: number) => number) | undefined;
    getTextWidth?: ((text: string, size: number) => number) | undefined;
  },
  text: string,
  fontSize: number,
): WatermarkMetrics {
  let textWidth: number;
  let textAscent: number;
  let textDescent: number;

  try {
    textWidth = measureTextWidth(font, text, fontSize);
    const metrics = getFontMetrics(font, fontSize);
    textAscent = metrics.ascent;
    textDescent = metrics.descent;
  } catch {
    textWidth = text.length * fontSize * 0.6;
    textAscent = fontSize * 0.8;
    textDescent = fontSize * 0.2;
  }

  return { textWidth, textAscent, textDescent };
}

export interface WatermarkTextMetrics {
  width: number;
  ascent: number;
  descent: number;
  fontSize: number;
}

export interface WatermarkImageBox {
  width: number;
  height: number;
}

export function resolveLogoBox(
  image:
    | {
        width?: number | undefined;
        height?: number | undefined;
        scale?: number | undefined;
      }
    | null
    | undefined,
  pageWidth: number,
  pageHeight: number,
  scaleMin = 0.02,
  scaleMax = 1,
): WatermarkImageBox | null {
  if (!image) return null;
  const minDimension = Math.min(pageWidth, pageHeight);
  const scale = Math.min(
    scaleMax,
    Math.max(
      scaleMin,
      typeof image.scale === "number" && Number.isFinite(image.scale)
        ? image.scale
        : 0.2,
    ),
  );
  const width = minDimension * scale;
  const height =
    image.width && image.height ? width * (image.height / image.width) : width;
  return { width, height };
}

function pageEdgeMargin(pageWidth: number, pageHeight: number): number {
  return Math.max(8, Math.min(pageWidth, pageHeight) * 0.02);
}

/** Top-left of image box in PDF y-up coords (y = top edge). */
function getImageBoxTopLeft(
  position: string,
  pageWidth: number,
  pageHeight: number,
  boxWidth: number,
  boxHeight: number,
  margin: number,
): { x: number; y: number } {
  const midX = (pageWidth - boxWidth) / 2;
  const midTop = pageHeight / 2 + boxHeight / 2;
  switch (position) {
    case "top-left":
      return { x: margin, y: pageHeight - margin };
    case "top-center":
      return { x: midX, y: pageHeight - margin };
    case "top-right":
      return { x: pageWidth - margin - boxWidth, y: pageHeight - margin };
    case "center-left":
      return { x: margin, y: midTop };
    case "center":
      return { x: midX, y: midTop };
    case "center-right":
      return { x: pageWidth - margin - boxWidth, y: midTop };
    case "bottom-left":
      return { x: margin, y: margin + boxHeight };
    case "bottom-center":
      return { x: midX, y: margin + boxHeight };
    case "bottom-right":
      return { x: pageWidth - margin - boxWidth, y: margin + boxHeight };
    default:
      return { x: midX, y: midTop };
  }
}

/** Logo placement; x/y = top-left in PDF y-up. */
interface WatermarkImagePlacement {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Text baseline in PDF y-up coords. */
interface WatermarkTextPlacement {
  x: number;
  y: number;
}

export interface WatermarkLayout {
  images: WatermarkImagePlacement[];
  texts: WatermarkTextPlacement[];
}

const WATERMARK_TEXT_GAP_FACTOR = 0.25;

export function computeWatermarkLayout(options: {
  pageWidth: number;
  pageHeight: number;
  isTiled: boolean;
  position: string;
  rotation: number;
  text?: WatermarkTextMetrics | null | undefined;
  image?: WatermarkImageBox | null | undefined;
}): WatermarkLayout {
  const { pageWidth, pageHeight, isTiled, position, rotation, text, image } =
    options;

  if (!text && !image) {
    return { images: [], texts: [] };
  }

  let anchors: Array<{ x: number; y: number }>;
  if (text) {
    anchors = isTiled
      ? computeTiledPositions({
          width: pageWidth,
          height: pageHeight,
          textWidth: text.width,
          textAscent: text.ascent,
          textDescent: text.descent,
          fontSize: text.fontSize,
          rotation,
        })
      : (() => {
          const [x, y] = getPositionCoordinates(
            position,
            pageWidth,
            pageHeight,
            text.width,
            text.ascent,
            text.descent,
            text.fontSize,
          );
          return [{ x, y }];
        })();
  } else if (image) {
    // Image-only: place box directly (not via text-baseline formulas).
    if (!isTiled) {
      const margin = pageEdgeMargin(pageWidth, pageHeight);
      const topLeft = getImageBoxTopLeft(
        position,
        pageWidth,
        pageHeight,
        image.width,
        image.height,
        margin,
      );
      return {
        images: [
          {
            x: topLeft.x,
            y: topLeft.y,
            width: image.width,
            height: image.height,
          },
        ],
        texts: [],
      };
    }
    const box: WatermarkImageBox = image;
    anchors = computeTiledPositions({
      width: pageWidth,
      height: pageHeight,
      textWidth: box.width,
      textAscent: box.height / 2,
      textDescent: box.height / 2,
      fontSize: box.height,
      rotation,
    });
  } else {
    anchors = [];
  }

  const gap = text ? text.fontSize * WATERMARK_TEXT_GAP_FACTOR : 0;

  const images: WatermarkImagePlacement[] = [];
  const texts: WatermarkTextPlacement[] = [];

  for (const anchor of anchors) {
    const textAnchor = text
      ? adjustForRotation(
          anchor.x,
          anchor.y,
          text.width,
          text.ascent,
          text.descent,
          rotation,
        )
      : anchor;

    if (image) {
      const imgX = text
        ? textAnchor.x + (text.width - image.width) / 2
        : anchor.x;
      const imgTopY = text
        ? textAnchor.y + text.ascent + gap + image.height
        : anchor.y + image.height / 2;
      images.push({
        x: imgX,
        y: imgTopY,
        width: image.width,
        height: image.height,
      });
    }
    if (text) {
      texts.push({ x: textAnchor.x, y: textAnchor.y });
    }
  }

  return { images, texts };
}
