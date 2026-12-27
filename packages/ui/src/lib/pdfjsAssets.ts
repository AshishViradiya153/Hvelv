import type * as ReactPdf from "react-pdf";

const PDFJS_ASSET_BASE = "/pdfjs";

export function getPdfWorkerUrl(): string {
  const path = `${PDFJS_ASSET_BASE}/pdf.worker.min.mjs`;
  if (typeof window === "undefined") {
    return path;
  }

  return new URL(path, window.location.origin).href;
}

type PdfDocumentOptions = NonNullable<ReactPdf.DocumentProps["options"]>;

export function getPdfOptions(): PdfDocumentOptions {
  return {
    cMapPacked: true,
    cMapUrl: `${PDFJS_ASSET_BASE}/cmaps/`,
    standardFontDataUrl: `${PDFJS_ASSET_BASE}/standard_fonts/`,
  };
}
