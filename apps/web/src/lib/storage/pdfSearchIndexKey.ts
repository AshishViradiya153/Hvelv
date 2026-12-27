/** Index key inside a version's derived prefix (next to `pages/*.webp`). */
const PDF_SEARCH_INDEX_FILE = "search/index.json.gz";

export function pdfSearchIndexObjectKey(keyDir: string): string {
  return `${keyDir}/${PDF_SEARCH_INDEX_FILE}`;
}

/** Derive the index key from a page image key (`<keyDir>/pages/<n>.<ext>`). */
export function indexKey(pagePath: string): string | null {
  const marker = "/pages/";
  const markerIndex = pagePath.lastIndexOf(marker);
  if (markerIndex <= 0) return null;
  return pdfSearchIndexObjectKey(pagePath.slice(0, markerIndex));
}
