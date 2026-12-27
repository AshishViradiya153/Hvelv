import "server-only";

import { PDF } from "@libpdf/core";
import type { Pixmap as MuPdfPixmap } from "mupdf";

import type { PdfSearchLine } from "@/features/documents/server/processing/pdfSearchModel";
import {
  extractPageSearchLines,
  type PdfSearchBudget,
} from "@/features/documents/server/processing/pdfTextExtraction";
import { isSafeLinkHref } from "@/features/viewer";
import {
  assertPdfWithinNativeLimit,
  loadMupdf,
  releaseMupdfHandles,
  releaseMupdfMemory,
} from "@/lib/mupdf/runtime";
import { toError } from "@/lib/utils/async/toError";

const PDF_RENDER_MAX_DIMENSION = 8000;
const PDF_RENDER_MAX_PIXELS = 32_000_000;

function canRenderAtScale(
  width: number,
  height: number,
  scale: number,
): boolean {
  return (
    Number.isFinite(scale) &&
    scale > 0 &&
    Number.isFinite(width * scale) &&
    Number.isFinite(height * scale) &&
    width * scale <= PDF_RENDER_MAX_DIMENSION &&
    height * scale <= PDF_RENDER_MAX_DIMENSION &&
    width * height * scale * scale <= PDF_RENDER_MAX_PIXELS
  );
}

function getOptimalPdfScale(
  width: number,
  height: number,
  requestedScale = 4,
): number {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    throw new RangeError("Invalid PDF page dimensions");
  }

  let scale = requestedScale || (width >= 1600 ? 2 : 3);
  if (!canRenderAtScale(width, height, scale)) {
    scale = Math.min(
      PDF_RENDER_MAX_DIMENSION / width,
      PDF_RENDER_MAX_DIMENSION / height,
      Math.sqrt(PDF_RENDER_MAX_PIXELS / (width * height)),
    );
    scale = Math.floor(scale * 1000) / 1000;
  }

  if (!canRenderAtScale(width, height, scale)) {
    throw new RangeError("PDF page dimensions exceed the rendering limit");
  }
  return scale;
}

export type PageImage = {
  pageNumber: number;
  imageBuffer: Buffer;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  scaleFactor: number;
  pageLinks?: Array<{ href: string; coords: string }> | undefined;
  searchLines?: PdfSearchLine[] | undefined;
};

/** Distinguishes "declined, do not retry" from a conversion failure. */
export class PageLimitError extends Error {
  readonly pageCount: number;
  readonly maxPages: number;

  constructor(pageCount: number, maxPages: number) {
    super(`PDF has ${pageCount} pages, limit is ${maxPages}`);
    this.name = "PageLimitError";
    this.pageCount = pageCount;
    this.maxPages = maxPages;
  }
}

async function preflightPageCount(
  pdfBuffer: Buffer,
  maxPages: number | undefined,
): Promise<number | null> {
  if (maxPages === undefined) return null;
  try {
    const pdf = await PDF.load(new Uint8Array(pdfBuffer));
    return pdf.getPageCount();
  } catch {
    return null;
  }
}

export async function convertPdfToImages(
  pdfBuffer: Buffer,
  options: {
    scale?: number | undefined;
    format?: "png" | "jpeg" | "webp" | undefined;
    quality?: number | undefined;
    onProgress?:
      | ((processedPages: number, totalPages: number) => void | Promise<void>)
      | undefined;
    progressThrottleMs?: number | undefined;
    onPage: (page: PageImage, totalPages: number) => void | Promise<void>;
    onPageConcurrency?: number | undefined;
    signal?: AbortSignal | undefined;
    maxPages?: number | undefined;
    extractSearchText?: boolean | undefined;
    searchTextBudget?: PdfSearchBudget | undefined;
  },
): Promise<{ pageCount: number }> {
  assertPdfWithinNativeLimit(pdfBuffer);
  const preflightCount = await preflightPageCount(pdfBuffer, options.maxPages);
  if (
    options.maxPages !== undefined &&
    preflightCount !== null &&
    preflightCount > options.maxPages
  ) {
    throw new PageLimitError(preflightCount, options.maxPages);
  }

  const [mupdfModule, { default: sharp }] = await Promise.all([
    loadMupdf(),
    import("sharp"),
  ]);
  const mupdf = mupdfModule.default;

  const {
    scale = 4.0,
    format = "png",
    onProgress,
    progressThrottleMs = 250,
    onPage,
  } = options;

  const requestedConcurrency = options.onPageConcurrency ?? 1;
  const onPageConcurrency = Number.isFinite(requestedConcurrency)
    ? Math.min(8, Math.max(1, Math.floor(requestedConcurrency)))
    : 1;

  console.warn(
    `[convertPdfToImages] Starting conversion with scale=${scale}, format=${format}`,
  );

  const pdfDoc = mupdf.Document.openDocument(pdfBuffer, "application/pdf");
  const numPages = pdfDoc.countPages();

  if (numPages === 0) {
    releaseMupdfHandles(pdfDoc);
    releaseMupdfMemory(mupdfModule);
    throw new Error("No pages found in PDF");
  }

  // Check before rendering: `onPage` has already uploaded every rendered page.
  if (options.maxPages !== undefined && numPages > options.maxPages) {
    releaseMupdfHandles(pdfDoc);
    releaseMupdfMemory(mupdfModule);
    throw new PageLimitError(numPages, options.maxPages);
  }

  let lastProgressAt = 0;

  let firstError: unknown = null;
  const inFlight: Array<Promise<void>> = [];

  try {
    for (let pageIndex = 0; pageIndex < numPages; pageIndex++) {
      if (firstError != null) break;
      if (options.signal?.aborted) {
        await Promise.allSettled(inFlight);
        const abortError = new Error("PDF conversion aborted");
        abortError.name = "AbortError";
        throw abortError;
      }

      const pageNumber = pageIndex + 1;
      const page = pdfDoc.loadPage(pageIndex);
      let pixmap: MuPdfPixmap | null = null;

      try {
        const bounds = page.getBounds();
        const [ulx, uly, lrx, lry] = bounds;
        const widthInPoints = Math.abs(lrx - ulx);
        const heightInPoints = Math.abs(lry - uly);

        if (
          !Number.isFinite(widthInPoints) ||
          !Number.isFinite(heightInPoints) ||
          widthInPoints <= 0 ||
          heightInPoints <= 0
        ) {
          throw new RangeError(
            `Invalid page dimensions: ${widthInPoints} × ${heightInPoints} points`,
          );
        }

        let searchLines: PdfSearchLine[] | undefined;
        if (
          options.extractSearchText &&
          (options.searchTextBudget?.remainingChars ?? 1) > 0
        ) {
          try {
            searchLines = extractPageSearchLines(
              page,
              heightInPoints,
              options.searchTextBudget,
            );
          } catch {
            searchLines = undefined;
          }
        }

        const calculatedScaleFactor = getOptimalPdfScale(
          widthInPoints,
          heightInPoints,
          scale,
        );
        let actualScaleFactor = calculatedScaleFactor;

        const docToScreen = mupdf.Matrix.scale(
          actualScaleFactor,
          actualScaleFactor,
        );

        try {
          pixmap = page.toPixmap(
            docToScreen,
            mupdf.ColorSpace.DeviceRGB,
            false,
            true,
          );
        } catch (error) {
          console.warn(
            `[convertPdfToImages] Pixmap creation failed for page ${pageNumber}, retrying with reduced scale:`,
            error,
          );
          const reducedScale = actualScaleFactor * 0.5;
          if (!canRenderAtScale(widthInPoints, heightInPoints, reducedScale)) {
            throw new RangeError(
              `Page ${pageNumber} dimensions exceed the rendering limit`,
              { cause: error },
            );
          }
          const reducedDocToScreen = mupdf.Matrix.scale(
            reducedScale,
            reducedScale,
          );
          pixmap = page.toPixmap(
            reducedDocToScreen,
            mupdf.ColorSpace.DeviceRGB,
            false,
            true,
          );
          actualScaleFactor = reducedScale;
        }

        let pageLinks: Array<{ href: string; coords: string }> | undefined;
        try {
          const links = page.getLinks();
          if (links.length > 0) {
            pageLinks = links
              .map((link) => {
                let href = link.getURI().trim();
                if (!isSafeLinkHref(href)) href = "";
                if (!link.isExternal()) {
                  try {
                    const pageIndex = pdfDoc.resolveLink(link);
                    if (Number.isInteger(pageIndex) && pageIndex >= 0) {
                      href = `#page=${pageIndex + 1}`;
                    }
                  } catch {
                    // Unresolvable destinations keep their original href.
                  }
                }
                const bounds = link.getBounds();
                if (!isSafeLinkHref(href)) {
                  console.warn(
                    `[convertPdfToImages] Page ${pageNumber}: Link has an invalid target or bounds:`,
                    { href, bounds },
                  );
                  return null;
                }
                const [x0, y0, x1, y1] = bounds;
                if (![x0, y0, x1, y1].every(Number.isFinite)) {
                  console.warn(
                    `[convertPdfToImages] Page ${pageNumber}: Link has non-finite bounds:`,
                    bounds,
                  );
                  return null;
                }
                const coords = [
                  Math.min(x0, x1),
                  Math.min(y0, y1),
                  Math.max(x0, x1),
                  Math.max(y0, y1),
                ];
                return { href, coords: coords.join(",") };
              })
              .filter(
                (link): link is { href: string; coords: string } =>
                  link !== null,
              );

            console.warn(
              `[convertPdfToImages] Page ${pageNumber}: Extracted ${pageLinks.length} links`,
            );
          } else {
            console.warn(
              `[convertPdfToImages] Page ${pageNumber}: No links found`,
            );
          }
        } catch (linkError) {
          console.warn(
            `[convertPdfToImages] Failed to extract links from page ${pageNumber}:`,
            linkError,
          );
          pageLinks = undefined;
        }

        let imageBuffer: Buffer;

        if (format === "jpeg") {
          const jpegBuffer = pixmap.asJPEG(options.quality || 90, false);
          imageBuffer = Buffer.from(jpegBuffer);
        } else if (format === "webp") {
          const pngBuffer = pixmap.asPNG();
          imageBuffer = await sharp(Buffer.from(pngBuffer))
            .webp({ quality: options.quality || 90 })
            .toBuffer();
        } else {
          const pngBuffer = pixmap.asPNG();
          imageBuffer = Buffer.from(pngBuffer);
        }

        const pageRecord: PageImage = {
          pageNumber,
          imageBuffer,
          width: pixmap.getWidth(),
          height: pixmap.getHeight(),
          originalWidth: widthInPoints,
          originalHeight: heightInPoints,
          scaleFactor: actualScaleFactor,
          pageLinks: pageLinks && pageLinks.length > 0 ? pageLinks : undefined,
          searchLines,
        };

        const task = Promise.resolve()
          .then(() => onPage(pageRecord, numPages))
          .catch((err: unknown) => {
            if (firstError == null) firstError = err;
          });
        inFlight.push(task);
        if (inFlight.length >= onPageConcurrency) {
          await inFlight.shift();
        }

        if (onProgress) {
          const now = Date.now();
          const shouldEmit =
            pageNumber === numPages ||
            now - lastProgressAt >= Math.max(0, progressThrottleMs);
          if (shouldEmit) {
            lastProgressAt = now;
            try {
              await onProgress(pageNumber, numPages);
            } catch {
              // Never fail conversion because progress callback failed
            }
          }
        }
      } finally {
        pixmap?.destroy();
        page.destroy();
      }
    }

    await Promise.all(inFlight);
    if (firstError != null) {
      throw toError(firstError);
    }

    console.warn(
      `[convertPdfToImages] Conversion completed: ${numPages} page(s)`,
    );

    return {
      pageCount: numPages,
    };
  } finally {
    releaseMupdfHandles(pdfDoc);
    releaseMupdfMemory(mupdfModule);
  }
}
