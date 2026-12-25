"use client";

import {
  normalizeRotation,
  THUMBNAIL_WIDTH,
  type PDFPageMetrics,
  type ReactPdfModule,
} from "./pdfViewerModel";

export function PDFSidebarThumbnail({
  pageMetrics,
  pageNumber,
  reactPdf,
  rotation,
  thumbnailAspectRatio,
}: {
  pageMetrics: PDFPageMetrics;
  pageNumber: number;
  reactPdf: ReactPdfModule;
  rotation: number;
  thumbnailAspectRatio: number;
}) {
  const effectiveRotation = normalizeRotation(pageMetrics.rotation + rotation);

  return (
    <div
      className="w-23 overflow-hidden rounded-md bg-white shadow-xs"
      style={{ aspectRatio: String(thumbnailAspectRatio) }}
    >
      <reactPdf.Thumbnail
        pageNumber={pageNumber}
        width={THUMBNAIL_WIDTH}
        rotate={effectiveRotation}
        className="flex size-full items-center justify-center [&_.react-pdf__Thumbnail__page]:m-0! [&_.react-pdf__Thumbnail__page]:h-auto! [&_.react-pdf__Thumbnail__page]:w-full! [&_.react-pdf__Thumbnail__page]:overflow-hidden [&_canvas]:h-auto! [&_canvas]:w-full!"
      />
    </div>
  );
}
