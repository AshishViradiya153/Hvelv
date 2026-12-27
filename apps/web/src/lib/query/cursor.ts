/** Append a cursor page param to a list URL, keeping existing query params. */
export function withCursor(url: string, cursor: string): string {
  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}cursor=${encodeURIComponent(cursor)}`;
}
