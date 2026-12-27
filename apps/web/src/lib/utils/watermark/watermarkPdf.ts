import {
  WATERMARK_IMAGE_SCALE_MAX,
  WATERMARK_IMAGE_SCALE_MIN,
  type WatermarkConfig,
} from "@/features/links/shared/utils/linkUtils";

import "server-only";

import {
  PDF,
  rgb,
  Standard14Font,
  StandardFonts,
  type EmbeddedFont,
  type PDFEmbeddedPage,
  type PDFImage,
  type PDFPage,
} from "@libpdf/core";

import {
  computeWatermarkLayout,
  getEffectiveFontSize,
  isWinAnsiEncodable,
  measureWatermark,
  resolveLogoBox,
  sanitizeTextForWinAnsi,
  type WatermarkImageBox,
  type WatermarkTextMetrics,
} from "./watermarkCore";
import { loadWatermarkFontBytes } from "./watermarkFont";
import { fetchWatermarkImageBytes } from "./watermarkImageConfig";
import {
  assertWatermarkContent,
  cropRectOf,
  hexToRgb,
  overlayPlacementForRotation,
  safeTemplateReplace,
  type WatermarkViewerStamp,
} from "./watermarkUtils";

export interface WatermarkPdfOptions {
  pdfBuffer: Uint8Array | Buffer;
  watermarkConfig: WatermarkConfig;
  viewerStamp: WatermarkViewerStamp;
  maxPages?: number | undefined;
}

interface ResolvedWatermarkFont {
  measure: Standard14Font | EmbeddedFont;
  draw: "Helvetica" | EmbeddedFont;
  drawText: string;
}

async function resolveWatermarkFont(
  pdf: PDF,
  rawText: string,
  fontFamily?: string,
): Promise<ResolvedWatermarkFont> {
  const explicitFont =
    fontFamily && fontFamily !== "helvetica" ? fontFamily : undefined;

  const tryEmbed = async (family: string): Promise<EmbeddedFont | null> => {
    const fontBytes = await loadWatermarkFontBytes(family);
    if (!fontBytes) return null;
    try {
      const font = pdf.embedFont(fontBytes);
      return font.canEncode(rawText) ? font : null;
    } catch (error) {
      console.warn("[watermarkPdf] Failed to embed Unicode font:", error);
      return null;
    }
  };

  if (explicitFont) {
    const font = await tryEmbed(explicitFont);
    if (font) {
      return { measure: font, draw: font, drawText: rawText };
    }
    console.warn(
      `[watermarkPdf] Font "${explicitFont}" unavailable; sanitizing watermark text.`,
    );
    return {
      measure: Standard14Font.of(StandardFonts.Helvetica),
      draw: "Helvetica",
      drawText: sanitizeTextForWinAnsi(rawText),
    };
  }

  if (isWinAnsiEncodable(rawText)) {
    return {
      measure: Standard14Font.of(StandardFonts.Helvetica),
      draw: "Helvetica",
      drawText: rawText,
    };
  }

  const font = await tryEmbed("liberation-sans");
  if (font) {
    return { measure: font, draw: font, drawText: rawText };
  }

  console.warn(
    "[watermarkPdf] Unicode font unavailable; sanitizing watermark text.",
  );
  return {
    measure: Standard14Font.of(StandardFonts.Helvetica),
    draw: "Helvetica",
    drawText: sanitizeTextForWinAnsi(rawText),
  };
}

/** Visible rect in unrotated user space; `getCropBox` returns bounds, so its
 *  width/height are extents (never opposite corners). */
function resolvePageLayoutRect(page: PDFPage): {
  originX: number;
  originY: number;
  width: number;
  height: number;
} {
  return cropRectOf(page.getCropBox(), page);
}

async function drawWatermarkOnPage(options: {
  pdf: PDF;
  page: PDFPage;
  watermarkConfig: WatermarkConfig;
  viewerStamp: WatermarkViewerStamp;
}): Promise<void> {
  const { pdf, page, watermarkConfig, viewerStamp } = options;

  const { width, height } = page;

  const rawWatermarkText = safeTemplateReplace(
    watermarkConfig.text,
    viewerStamp,
  );
  // A template can resolve to nothing: never hand back a blank overlay.
  assertWatermarkContent(rawWatermarkText, Boolean(watermarkConfig.image?.url));
  const hasText = rawWatermarkText.trim().length > 0;

  let resolved: ResolvedWatermarkFont | null = null;
  let textColor: ReturnType<typeof rgb> | null = null;
  let textMetrics: WatermarkTextMetrics | null = null;
  const fontSize = getEffectiveFontSize(
    Math.min(width, height),
    watermarkConfig.fontSize,
  );

  if (hasText) {
    resolved = await resolveWatermarkFont(
      pdf,
      rawWatermarkText,
      watermarkConfig.fontFamily,
    );
    const colorRgb = hexToRgb(watermarkConfig.color);
    textColor = colorRgb
      ? rgb(colorRgb.r, colorRgb.g, colorRgb.b)
      : rgb(0, 0, 0);
    const { textWidth, textAscent, textDescent } = measureWatermark(
      resolved.measure,
      resolved.drawText,
      fontSize,
    );
    textMetrics = {
      width: textWidth,
      ascent: textAscent,
      descent: textDescent,
      fontSize,
    };
  }

  let image: PDFImage | null = null;
  let imageBox: WatermarkImageBox | null = null;
  if (watermarkConfig.image?.url) {
    const imageBytes = await fetchWatermarkImageBytes(
      watermarkConfig.image.url,
    );
    image = pdf.embedImage(imageBytes);
    imageBox = resolveLogoBox(
      watermarkConfig.image,
      width,
      height,
      WATERMARK_IMAGE_SCALE_MIN,
      WATERMARK_IMAGE_SCALE_MAX,
    );
  }

  const layout = computeWatermarkLayout({
    pageWidth: width,
    pageHeight: height,
    isTiled: watermarkConfig.isTiled,
    position: watermarkConfig.position,
    rotation: watermarkConfig.rotation,
    text: textMetrics,
    image: imageBox,
  });

  if (image) {
    for (const img of layout.images) {
      // Layout stores top-left in PDF y-up; drawImage anchors at bottom-left.
      page.drawImage(image, {
        x: img.x,
        y: img.y - img.height,
        width: img.width,
        height: img.height,
        opacity: watermarkConfig.opacity,
        rotate: { angle: watermarkConfig.rotation, origin: "center" },
      });
    }
  }

  if (resolved && textColor && hasText) {
    for (const t of layout.texts) {
      page.drawText(resolved.drawText, {
        x: t.x,
        y: t.y,
        size: fontSize,
        font: resolved.draw,
        color: textColor,
        opacity: watermarkConfig.opacity,
        rotate: { angle: watermarkConfig.rotation },
      });
    }
  }
}

export async function buildWatermarkOverlayPdf(options: {
  width: number;
  height: number;
  watermarkConfig: WatermarkConfig;
  viewerStamp: WatermarkViewerStamp;
}): Promise<Uint8Array> {
  const { width, height, watermarkConfig, viewerStamp } = options;

  const pdf = PDF.create();
  const page = pdf.addPage({ width, height });

  await drawWatermarkOnPage({ pdf, page, watermarkConfig, viewerStamp });

  return await pdf.save();
}

export async function watermarkPdfBuffer(
  options: WatermarkPdfOptions,
): Promise<Buffer> {
  const { pdfBuffer, watermarkConfig, viewerStamp, maxPages } = options;

  const pdf = await PDF.load(new Uint8Array(pdfBuffer));
  const pageCount = pdf.getPageCount();

  if (maxPages !== undefined && pageCount > maxPages) {
    throw new Error(`Document too large - Maximum ${maxPages} pages supported`);
  }

  const embeddedCache = new Map<string, PDFEmbeddedPage>();

  for (let i = 0; i < pageCount; i++) {
    const page = pdf.getPage(i);
    if (!page) {
      throw new Error(`Page ${i + 1} not found`);
    }

    const rect = resolvePageLayoutRect(page);
    // The overlay is laid out in the viewer's orientation; a quarter turn
    // swaps its dimensions and is undone when placing it on the page.
    const quarterTurn = page.rotation === 90 || page.rotation === 270;
    const overlayWidth = quarterTurn ? rect.height : rect.width;
    const overlayHeight = quarterTurn ? rect.width : rect.height;
    const sizeKey = `${overlayWidth}x${overlayHeight}`;
    let embedded = embeddedCache.get(sizeKey);

    if (!embedded) {
      const overlayDoc = PDF.create();
      const overlayPage = overlayDoc.addPage({
        width: overlayWidth,
        height: overlayHeight,
      });

      await drawWatermarkOnPage({
        pdf: overlayDoc,
        page: overlayPage,
        watermarkConfig,
        viewerStamp,
      });

      embedded = await pdf.embedPage(overlayDoc, 0);
      embeddedCache.set(sizeKey, embedded);
    }

    const placement = overlayPlacementForRotation({
      rotation: page.rotation,
      originX: rect.originX,
      originY: rect.originY,
      width: rect.width,
      height: rect.height,
    });
    page.drawPage(embedded, {
      x: placement.x,
      y: placement.y,
      ...(placement.rotate !== undefined
        ? {
            rotate: {
              angle: placement.rotate,
              origin: { x: placement.x, y: placement.y },
            },
          }
        : {}),
    });
  }

  const bytes = await pdf.save();
  return Buffer.from(bytes);
}
