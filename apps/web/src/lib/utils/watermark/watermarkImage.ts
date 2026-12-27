import type {
  WatermarkConfig,
  WatermarkFontFamily,
} from "@/features/links/shared/utils/linkUtils";

import "server-only";

import type {
  Document as MuPdfDocument,
  Page as MuPdfPage,
  Pixmap as MuPdfPixmap,
} from "mupdf";
import type { Sharp } from "sharp";

import { env } from "@/lib/env";
import {
  assertPdfWithinNativeLimit,
  loadMupdf,
  releaseMupdfMemory,
} from "@/lib/mupdf/runtime";
import {
  MAX_IMAGE_DIMENSION,
  MAX_IMAGE_PIXELS,
} from "@/lib/utils/file/imageLimits";
import { escapeXml } from "@/lib/utils/watermark/ooxmlPackage";

import {
  computeWatermarkLayout,
  createStandardHelvetica,
  getEffectiveFontSize,
  isWinAnsiEncodable,
  measureWatermark,
} from "./watermarkCore";
import { buildWatermarkOverlayPdf } from "./watermarkPdf";
import {
  assertWatermarkContent,
  overlayRasterScale,
  safeTemplateReplace,
  watermarkImageContentType,
  watermarkImageOutputFormat,
  type WatermarkViewerStamp,
} from "./watermarkUtils";

interface WatermarkImageOptions {
  imageBuffer: Buffer;
  watermarkConfig: WatermarkConfig;
  viewerStamp: WatermarkViewerStamp;
}

interface PdfOverlayOptions {
  imageBuffer: Buffer;
  watermarkConfig: WatermarkConfig;
  viewerStamp: WatermarkViewerStamp;
  imageWidth: number;
  imageHeight: number;
  originalFormat?: string | null | undefined;
}

interface SvgWatermarkOptions {
  text: string;
  width: number;
  height: number;
  fontSize: number;
  color: string;
  opacity: number;
  rotation: number;
  textWidth: number;
  textAscent: number;
  textDescent: number;
  fontFamily?: WatermarkFontFamily | undefined;
  isTiled: boolean;
  position: string;
}

interface MuPdfDisposable {
  destroy(): void;
}

/** Bytes plus the MIME they actually are: callers must never label the
 *  re-encoded output with the source's content type. */
export type WatermarkedImageResult = {
  buffer: Buffer;
  contentType: string;
};

async function encodeToOriginalFormat(
  sharpInstance: Sharp,
  format: string | null | undefined,
): Promise<WatermarkedImageResult> {
  const output = watermarkImageOutputFormat(format);
  let buffer: Buffer;
  switch (output) {
    case "jpeg":
      buffer = await sharpInstance
        .removeAlpha()
        .jpeg({ quality: 90, mozjpeg: true })
        .toBuffer();
      break;
    case "webp":
      buffer = await sharpInstance.webp({ quality: 90 }).toBuffer();
      break;
    case "gif":
      buffer = await sharpInstance.gif().toBuffer();
      break;
    case "tiff":
      buffer = await sharpInstance.tiff().toBuffer();
      break;
    case "png":
      buffer = await sharpInstance.png().toBuffer();
      break;
  }
  return { buffer, contentType: watermarkImageContentType(format) };
}

async function loadSharp() {
  const mod = await import("sharp");
  const sharp = mod.default;
  sharp.concurrency(1);
  return sharp;
}

function isTimingDebugEnabled(): boolean {
  return env.WATERMARK_DEBUG_TIMING === true;
}

function logTiming(label: string, startedAt: number): void {
  console.warn(`[watermarkImage] ${label}: ${Date.now() - startedAt}ms`);
}

function isFontconfigFailure(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes("fontconfig") || msg.includes("Fontconfig error");
}

function destroyMuPdfResource(
  resource: MuPdfDisposable | null | undefined,
): void {
  try {
    resource?.destroy();
  } catch {
    // Best-effort; never mask the primary error.
  }
}

function assertNonEmptyBuffer(buffer: Buffer, context: string): Buffer {
  if (buffer.length === 0) {
    throw new Error(`${context} buffer is empty`);
  }
  return buffer;
}

function assertNonEmptyResult(
  result: WatermarkedImageResult,
  context: string,
): WatermarkedImageResult {
  assertNonEmptyBuffer(result.buffer, context);
  return result;
}

const MAX_WATERMARK_INPUT_BYTES = 20_000_000;

export async function watermarkImage(
  options: WatermarkImageOptions,
): Promise<WatermarkedImageResult> {
  const { imageBuffer, watermarkConfig, viewerStamp } = options;
  if (imageBuffer.byteLength > MAX_WATERMARK_INPUT_BYTES) {
    throw new Error(
      `Input image too large (${imageBuffer.byteLength} bytes, max ${MAX_WATERMARK_INPUT_BYTES})`,
    );
  }
  const sharp = await loadSharp();
  const debugTiming = isTimingDebugEnabled();

  const metadata = await sharp(imageBuffer).metadata();
  const width = metadata.width;
  const height = metadata.height;
  const format = metadata.format;

  if (
    width === 0 ||
    height === 0 ||
    width > MAX_IMAGE_DIMENSION ||
    height > MAX_IMAGE_DIMENSION ||
    width * height > MAX_IMAGE_PIXELS
  ) {
    throw new Error(
      `Invalid or oversized image dimensions (${width}x${height})`,
    );
  }

  const watermarkText = safeTemplateReplace(watermarkConfig.text, viewerStamp);
  // A template can resolve to nothing: never return the original pixels.
  assertWatermarkContent(watermarkText, Boolean(watermarkConfig.image));
  const fontSize = getEffectiveFontSize(
    Math.min(width, height),
    watermarkConfig.fontSize,
  );
  const metrics = measureWatermark(
    createStandardHelvetica(),
    watermarkText,
    fontSize,
  );

  const usePdfOverlay =
    !isWinAnsiEncodable(watermarkText) || Boolean(watermarkConfig.image);

  if (usePdfOverlay) {
    return watermarkImageViaPdfOverlay({
      imageBuffer,
      watermarkConfig,
      viewerStamp,
      imageWidth: width,
      imageHeight: height,
      originalFormat: format,
    });
  }

  const svgWatermark = createWatermarkSVG({
    text: watermarkText,
    width,
    height,
    fontSize,
    color: watermarkConfig.color,
    opacity: watermarkConfig.opacity,
    rotation: watermarkConfig.rotation,
    textWidth: metrics.textWidth,
    textAscent: metrics.textAscent,
    textDescent: metrics.textDescent,
    fontFamily: watermarkConfig.fontFamily,
    isTiled: watermarkConfig.isTiled,
    position: watermarkConfig.position,
  });

  const svgBuffer = Buffer.from(svgWatermark);

  try {
    const svgStart = debugTiming ? Date.now() : 0;
    const watermarkedImage = await encodeToOriginalFormat(
      sharp(imageBuffer).composite([{ input: svgBuffer, top: 0, left: 0 }]),
      format,
    );
    if (debugTiming) logTiming("Sharp SVG render total", svgStart);
    return assertNonEmptyResult(watermarkedImage, "Watermarked image");
  } catch (error) {
    if (!isFontconfigFailure(error)) {
      throw new Error(
        `Failed to watermark image: ${error instanceof Error ? error.message : String(error)}`,
        { cause: error },
      );
    }

    // Sharp SVG text needs fontconfig; fall back to PDF → MuPDF.
    console.warn(
      "[watermarkImage] Sharp SVG failed due to fontconfig; falling back to PDF overlay.",
    );
    const fallbackStart = debugTiming ? Date.now() : 0;
    const result = await watermarkImageViaPdfOverlay({
      imageBuffer,
      watermarkConfig,
      viewerStamp,
      imageWidth: width,
      imageHeight: height,
      originalFormat: format,
    });
    if (debugTiming) logTiming("PDF fallback total", fallbackStart);
    return result;
  }
}

async function watermarkImageViaPdfOverlay(
  options: PdfOverlayOptions,
): Promise<WatermarkedImageResult> {
  const {
    imageBuffer,
    watermarkConfig,
    viewerStamp,
    imageWidth,
    imageHeight,
    originalFormat,
  } = options;

  const debugTiming = isTimingDebugEnabled();

  const [mupdfModule, sharp] = await Promise.all([loadMupdf(), loadSharp()]);
  const mupdf = mupdfModule.default;

  const tOverlayStart = debugTiming ? Date.now() : 0;
  const overlayBytes = await buildWatermarkOverlayPdf({
    width: imageWidth,
    height: imageHeight,
    watermarkConfig,
    viewerStamp,
  });
  if (debugTiming) logTiming("PDF overlay build", tOverlayStart);
  assertPdfWithinNativeLimit(overlayBytes);

  const tRasterStart = debugTiming ? Date.now() : 0;
  const pdfDoc: MuPdfDocument = mupdf.Document.openDocument(
    overlayBytes,
    "application/pdf",
  );
  let page: MuPdfPage | null = null;
  let pixmap: MuPdfPixmap | null = null;
  let rasterizedOverlay: Buffer;
  // Cap the raster: the overlay is mostly transparent, so full source
  // resolution buys nothing but a huge RGBA pixmap.
  const rasterScale = overlayRasterScale(imageWidth, imageHeight);

  try {
    page = pdfDoc.loadPage(0);

    pixmap = page.toPixmap(
      mupdf.Matrix.scale(rasterScale, rasterScale),
      mupdf.ColorSpace.DeviceRGB,
      true, // alpha
      true, // showExtras
    );

    rasterizedOverlay = Buffer.from(pixmap.asPNG());
  } finally {
    destroyMuPdfResource(pixmap);
    destroyMuPdfResource(page);
    destroyMuPdfResource(pdfDoc);
    releaseMupdfMemory(mupdfModule);
  }

  if (debugTiming) logTiming("MuPDF rasterize", tRasterStart);
  assertNonEmptyBuffer(rasterizedOverlay, "Watermark overlay PNG");

  // Sharp composites only same-or-smaller overlays: bring the bounded raster
  // back to the source size before blending.
  const overlayPng =
    rasterScale === 1
      ? rasterizedOverlay
      : await sharp(rasterizedOverlay)
          .resize(imageWidth, imageHeight, { fit: "fill" })
          .png()
          .toBuffer();

  const tCompositeStart = debugTiming ? Date.now() : 0;
  const result = await encodeToOriginalFormat(
    sharp(imageBuffer).composite([{ input: overlayPng, top: 0, left: 0 }]),
    originalFormat,
  );
  if (debugTiming) logTiming("PDF fallback composite", tCompositeStart);
  return assertNonEmptyResult(result, "Watermarked image");
}

function svgFontAttributes(fontFamily?: WatermarkFontFamily): {
  fontFamily: string;
  fontWeight: string;
  fontStyle: string;
} {
  const attrs = {
    fontFamily: "Helvetica, Arial, sans-serif",
    fontWeight: "normal",
    fontStyle: "normal",
  };

  switch (fontFamily) {
    case "liberation-sans":
      attrs.fontFamily = "Liberation Sans, Arial, sans-serif";
      break;
    case "liberation-sans-bold":
      attrs.fontFamily = "Liberation Sans, Arial, sans-serif";
      attrs.fontWeight = "bold";
      break;
    case "liberation-sans-italic":
      attrs.fontFamily = "Liberation Sans, Arial, sans-serif";
      attrs.fontStyle = "italic";
      break;
    case "liberation-sans-bold-italic":
      attrs.fontFamily = "Liberation Sans, Arial, sans-serif";
      attrs.fontWeight = "bold";
      attrs.fontStyle = "italic";
      break;
    case "helvetica":
    case undefined:
    default:
      break;
  }

  return attrs;
}

function createWatermarkSVG(params: SvgWatermarkOptions): string {
  const {
    text,
    width,
    height,
    fontSize,
    color,
    opacity,
    rotation,
    textWidth,
    textAscent,
    textDescent,
    fontFamily,
    isTiled,
    position,
  } = params;

  const layout = computeWatermarkLayout({
    pageWidth: width,
    pageHeight: height,
    isTiled,
    position,
    rotation,
    text: {
      width: textWidth,
      ascent: textAscent,
      descent: textDescent,
      fontSize,
    },
  });

  const font = svgFontAttributes(fontFamily);
  const fill = escapeXml(color);
  const family = escapeXml(font.fontFamily);
  const escapedText = escapeXml(text);

  const textElements = layout.texts.map(({ x, y }) => {
    const svgX = x;
    const svgY = height - y;
    return `<text x="${svgX}" y="${svgY}" font-size="${fontSize}" fill="${fill}" opacity="${opacity}" transform="rotate(-${rotation} ${svgX} ${svgY})" font-family="${family}" font-weight="${font.fontWeight}" font-style="${font.fontStyle}" text-anchor="start">${escapedText}</text>`;
  });

  return `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
  ${textElements.join("\n  ")}
</svg>`;
}
