import {
  getFileCategoryFromMime,
  isDwgMimeType,
  isViewerDownloadOnlyMime,
  MAX_PDF_PROCESS_BYTES,
} from "@/lib/constants/fileTypes";

export async function getPageCount(
  contentType: string | null,
  file?: File | Blob | null,
): Promise<number | null> {
  if (!contentType) {
    return 1;
  }

  if (isDwgMimeType(contentType) || isViewerDownloadOnlyMime(contentType)) {
    return null;
  }

  const fileCategory = getFileCategoryFromMime(contentType);

  if (!fileCategory) {
    return 1;
  }

  switch (fileCategory) {
    case "pdf": {
      if (!file) {
        console.warn("PDF file not available for page count extraction");
        return 1;
      }

      if (file.size > MAX_PDF_PROCESS_BYTES) {
        return 1;
      }

      try {
        const { PDF } = await import("@libpdf/core");
        const arrayBuffer = await file.arrayBuffer();
        const bytes = new Uint8Array(arrayBuffer);
        const pdf = await PDF.load(bytes);
        const pageCount = pdf.getPageCount();
        console.warn(`PDF page count extracted: ${pageCount} pages`);
        return pageCount;
      } catch (error) {
        console.error("Error extracting PDF page count:", error);
        return 1;
      }
    }

    case "sheet": {
      return 1;
    }

    case "docs":
    case "slides": {
      return 1;
    }

    case "cad": {
      return 1;
    }

    case "image": {
      return 1;
    }

    case "zip":
    case "map":
    case "email": {
      return null;
    }

    case "video": {
      return null;
    }

    default: {
      return 1;
    }
  }
}
