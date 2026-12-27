/** Allowed schemes plus PDF page anchors; everything else is dropped. */
const SAFE_SCHEME_RE = /^(https?|mailto|tel):/i;
const PAGE_ANCHOR_RE = /^#page=\d+$/i;

export function isSafeLinkHref(href: string | null | undefined): boolean {
  const trimmed = href?.trim();
  if (!trimmed) return false;
  if (PAGE_ANCHOR_RE.test(trimmed)) return true;
  return SAFE_SCHEME_RE.test(trimmed);
}
