/** No DOM APIs - safe on both client stores and server handlers. */

/** `"count-maxUpdatedAtMs"` - cheap version for small admin catalogs. */
export function buildCountMaxUpdatedEtag(
  count: number,
  maxUpdatedAtMs: number,
): string {
  return `"${count}-${maxUpdatedAtMs}"`;
}

/** Normalize weak / multi-value If-None-Match and ETag headers. */
export function normalizeEtag(value: string | null | undefined): string | null {
  if (!value) return null;
  const first = value.split(",")[0]?.trim();
  if (!first || first === "*") return null;
  return first.replace(/^W\//i, "");
}
