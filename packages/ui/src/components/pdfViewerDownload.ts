import { readCappedResponseBytes } from "../lib/responseBytes";
import {
  getPdfFileName,
  normalizeRotation,
  type PageRotationDeltas,
} from "./pdfViewerModel";

export const PDF_DOWNLOAD_MAX_BYTES = 100 * 1024 * 1024;

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = "noopener";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export async function downloadRotatedPdf({
  file,
  fileName,
  pageRotationDeltas,
}: {
  file: string;
  fileName: string;
  pageRotationDeltas: PageRotationDeltas;
}) {
  const response = await fetch(file);

  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error(`Failed to download PDF (${response.status})`);
  }

  const pdfBytes = await readCappedResponseBytes(
    response,
    PDF_DOWNLOAD_MAX_BYTES,
    "PDF",
  );

  if (pageRotationDeltas.size === 0) {
    downloadBlob(new Blob([pdfBytes], { type: "application/pdf" }), fileName);
    return;
  }

  const { PDF } = await import("@libpdf/core");
  const pdf = await PDF.load(pdfBytes);

  pdf.getPages().forEach((page, index) => {
    const pageNumber = index + 1;
    const rotationDelta = pageRotationDeltas.get(pageNumber) ?? 0;

    if (!rotationDelta) return;

    page.setRotation(
      normalizeRotation(page.rotation + rotationDelta) as 0 | 90 | 180 | 270,
    );
  });

  const nextPdfBytes = await pdf.save();
  const hasPageRotationChanges = pageRotationDeltas.size > 0;

  downloadBlob(
    new Blob([nextPdfBytes.slice().buffer], {
      type: "application/pdf",
    }),
    hasPageRotationChanges ? getPdfFileName(fileName) : fileName,
  );
}
