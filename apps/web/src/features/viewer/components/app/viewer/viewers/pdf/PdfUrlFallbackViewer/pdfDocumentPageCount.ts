export function getPdfDocumentPageCount(pdf: unknown): number | null {
  if (!pdf || typeof pdf !== "object") return null;
  const pageCount = (pdf as { numPages?: unknown }).numPages;
  return typeof pageCount === "number" &&
    Number.isInteger(pageCount) &&
    pageCount > 0
    ? pageCount
    : null;
}
