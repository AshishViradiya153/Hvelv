export const ALLOWED_SCHEMES = ["http", "https"] as const;

export function isAllowedRichTextScheme(scheme: string): boolean {
  return (ALLOWED_SCHEMES as readonly string[]).includes(scheme.toLowerCase());
}

/** One href policy for both rich-text sanitizers: normalise like browsers
 *  (strip control chars, `\\`→`/`) before the scheme check; null = drop. */
export function safeHref(href: string): string | null {
  const value = href.replace(/[\p{Cc}\s]+/gu, "");
  if (!value || value.startsWith("//") || value.startsWith("\\\\")) {
    return null;
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) {
    const scheme = value.slice(0, value.indexOf(":"));
    return isAllowedRichTextScheme(scheme) ? value : null;
  }
  return value;
}
