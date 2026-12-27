/** ASCII `filename` + RFC 5987 `filename*`; the ASCII fallback keeps S3 happy. */
export function buildContentDisposition(
  disposition: "inline" | "attachment",
  filename: string,
): string {
  const safe = filename.replace(/["\\\r\n]/g, "_");
  const ascii = safe.replace(/[^\x20-\x7E]/g, "_");
  const utf8 = encodeURIComponent(safe).replace(/'/g, "%27");
  return `${disposition}; filename="${ascii}"; filename*=UTF-8''${utf8}`;
}

export function buildAttachmentDisposition(filename: string): string {
  return buildContentDisposition("attachment", filename);
}

/** Attachment response headers: RFC 5987 filename, no-store, nosniff. */
export function attachmentHeaders(
  contentType: string,
  filename: string,
  cacheControl: string,
  contentLength?: number | undefined,
): Record<string, string> {
  return {
    "Content-Type": contentType,
    "Content-Disposition": buildAttachmentDisposition(filename),
    "Cache-Control": cacheControl,
    "X-Content-Type-Options": "nosniff",
    ...(contentLength !== undefined
      ? { "Content-Length": String(contentLength) }
      : {}),
  };
}
