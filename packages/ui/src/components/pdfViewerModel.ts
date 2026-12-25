import type * as React from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type * as ReactPdf from "react-pdf";

import { PDF_VIEWER_ZOOM_OPTIONS } from "./viewerToolbarZoom";

export type ReactPdfModule = typeof ReactPdf;
export type PageRotationDeltas = Map<number, number>;

export type PDFPageMetrics = {
  width: number;
  height: number;
  rotation: number;
};

export type PDFViewerPageOverlayProps = {
  readonly pageNumber: number;
  readonly pageWidth: number;
  readonly pageHeight: number;
  readonly scale: number;
  readonly rotation: number;
};

export type PDFViewerHandle = {
  scrollToPage: (pageNumber: number, options?: ScrollIntoViewOptions) => void;
  scrollToPageArea: (
    pageNumber: number,
    area: {
      top: number;
      left?: number | undefined;
      width?: number | undefined;
      height?: number | undefined;
    },
    options?: ScrollToOptions,
  ) => void;
  getViewportElement: () => HTMLDivElement | null;
};

export type PDFViewerScrollDirection = "forward" | "backward" | "none";

export type PDFViewerVisiblePagesRange = {
  activePage: number;
  endPage: number;
  isFastScrolling: boolean;
  numPages: number;
  pageRenderBuffer: number;
  scrollDirection: PDFViewerScrollDirection;
  startPage: number;
};

export type PDFViewerRenderRange = {
  endPage: number;
  startPage: number;
};

export type PDFViewerProps = {
  readonly ref?: React.Ref<PDFViewerHandle> | undefined;
  readonly file?: string | undefined;
  readonly className?: string | undefined;
  readonly documentOptions?: ReactPdf.DocumentProps["options"] | undefined;
  readonly defaultThumbnailSidebarOpen?: boolean | undefined;
  readonly defaultZoom?: number | undefined;
  readonly pageWidth?: number | undefined;
  readonly pageHeight?: number | undefined;
  readonly pageNumbers?: number[] | undefined;
  readonly pageRenderBuffer?: number | undefined;
  readonly setRenderRange?:
    | ((visiblePagesRange: PDFViewerVisiblePagesRange) => PDFViewerRenderRange)
    | undefined;
  readonly downloadFileName?: string | undefined;
  readonly showDownload?: boolean | undefined;
  readonly showToolbar?: boolean | undefined;
  readonly showRotateControls?: boolean | undefined;
  readonly showUpload?: boolean | undefined;
  readonly toolbarActions?: React.ReactNode | undefined;
  readonly pageClassName?:
    ((pageNumber: number) => string | undefined) | undefined;
  readonly renderPageOverlay?:
    ((props: PDFViewerPageOverlayProps) => React.ReactNode) | undefined;
  readonly onActivePageChange?: ((pageNumber: number) => void) | undefined;
  readonly onDocumentLoadSuccess?: ((numPages: number) => void) | undefined;
  readonly onPdfUpload?: ((file: File) => void) | undefined;
  readonly onPagePointerDown?:
    | ((event: React.PointerEvent<HTMLDivElement>, pageNumber: number) => void)
    | undefined;
  readonly onPagePointerMove?:
    | ((event: React.PointerEvent<HTMLDivElement>, pageNumber: number) => void)
    | undefined;
  readonly onPagePointerUp?:
    | ((event: React.PointerEvent<HTMLDivElement>, pageNumber: number) => void)
    | undefined;
  readonly onPagePointerCancel?:
    | ((event: React.PointerEvent<HTMLDivElement>, pageNumber: number) => void)
    | undefined;
};

export const DEFAULT_PAGE_WIDTH = 612;
export const DEFAULT_PAGE_HEIGHT = 792;
export const DEFAULT_ZOOM = 1;
export const PDF_ZOOM_OPTIONS = PDF_VIEWER_ZOOM_OPTIONS;
export const MAX_DEVICE_PIXEL_RATIO = 2;
export const DEFAULT_PAGE_RENDER_BUFFER = 4;
export const SCROLL_VELOCITY_PX_PER_MS = 1;
export const SCROLL_IDLE_TIMEOUT_MS = 180;
export const PAGE_VIRTUALIZER_PADDING = 24;
export const PAGE_VIRTUALIZER_GAP = 24;
export const THUMBNAIL_PADDING = 16;
export const THUMB_CHROME_HEIGHT = 48;
export const THUMBNAIL_ITEM_GAP = 12;
export const THUMBNAIL_WIDTH = 92;
export const MAX_PDF_SEARCH_HIGHLIGHTS = 500;

export type SearchHighlight = {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
};

export function areNumberSetsEqual(left: Set<number>, right: Set<number>) {
  if (left.size !== right.size) return false;

  for (const value of left) {
    if (!right.has(value)) return false;
  }

  return true;
}

export function normalizeRotation(rotation: number) {
  return (((Math.round(rotation / 90) * 90) % 360) + 360) % 360;
}

export function isQuarterTurn(rotation: number) {
  return Math.abs(normalizeRotation(rotation) / 90) % 2 === 1;
}

export function getPageDimensions(metrics: PDFPageMetrics, rotation: number) {
  return isQuarterTurn(rotation)
    ? { width: metrics.height, height: metrics.width }
    : { width: metrics.width, height: metrics.height };
}

export function ensurePdfExtension(fileName: string) {
  return fileName.toLowerCase().endsWith(".pdf") ? fileName : `${fileName}.pdf`;
}

export function getPdfDownloadFileName(
  fileName: string | undefined,
  file: string,
) {
  if (fileName?.trim()) return ensurePdfExtension(fileName.trim());

  const pathname = file.split(/[?#]/)[0] ?? "";
  const rawName = pathname.split("/").pop() || "document.pdf";

  try {
    return ensurePdfExtension(decodeURIComponent(rawName));
  } catch {
    return ensurePdfExtension(rawName);
  }
}

export function getPdfFileName(fileName: string) {
  return fileName.replace(/\.pdf$/i, "-rotated.pdf");
}

export async function getPdfPageMetrics(
  pdf: PDFDocumentProxy,
  pageNumber: number,
): Promise<PDFPageMetrics> {
  const page = await pdf.getPage(pageNumber);
  const viewport = page.getViewport({ scale: 1, rotation: 0 });

  return {
    width: viewport.width,
    height: viewport.height,
    rotation: normalizeRotation(page.rotate),
  };
}

export function clampPageNumber(
  pageNumber: number,
  renderedPageNumbers: number[],
) {
  if (!renderedPageNumbers.length) return pageNumber;

  const minPage = Math.min(...renderedPageNumbers);
  const maxPage = Math.max(...renderedPageNumbers);

  return Math.min(Math.max(pageNumber, minPage), maxPage);
}

export function normalizeRenderRange(
  range: PDFViewerRenderRange,
  renderedPageNumbers: number[],
) {
  const startPage = clampPageNumber(
    Math.min(range.startPage, range.endPage),
    renderedPageNumbers,
  );
  const endPage = clampPageNumber(
    Math.max(range.startPage, range.endPage),
    renderedPageNumbers,
  );

  return { startPage, endPage };
}

export function getPageRenderPriority({
  activePage,
  pageNumber,
  scrollDirection,
}: {
  activePage: number;
  pageNumber: number;
  scrollDirection: PDFViewerScrollDirection;
}) {
  const distance = Math.abs(pageNumber - activePage);

  if (pageNumber === activePage) return -1000;

  if (scrollDirection === "forward") {
    return pageNumber > activePage ? distance : distance + 1000;
  }

  if (scrollDirection === "backward") {
    return pageNumber < activePage ? distance : distance + 1000;
  }

  return distance;
}
