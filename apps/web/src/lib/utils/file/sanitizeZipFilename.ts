export const sanitizeZipFileName = (
  name: string | null | undefined,
  fallback: string = "download",
): string => {
  if (!name || typeof name !== "string" || name.trim().length === 0) {
    return fallback;
  }

  // Invalid filesystem chars become "-", and `..` can never survive, so the
  // name cannot traverse directories. Spacing and case are left readable.
  let sanitized = name
    .trim()
    // eslint-disable-next-line no-control-regex -- intentional: filenames must not carry control chars
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/[<>:"/\\|?*]/g, "-")
    .replace(/\.\./g, "-")
    .replace(/^[\s.]+|[\s.]+$/g, "");

  if (!sanitized || sanitized.length === 0) {
    return fallback;
  }

  // Cap at 100 to leave room for the date and .zip suffix (fs limit is 255).
  // Slice by code points so an emoji is never cut into a lone surrogate.
  if ([...sanitized].length > 100) {
    sanitized = [...sanitized].slice(0, 100).join("").trim();
  }

  // Windows reserves device names regardless of extension ("CON.zip").
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(sanitized)) {
    return `_${sanitized}`;
  }

  return sanitized;
};
