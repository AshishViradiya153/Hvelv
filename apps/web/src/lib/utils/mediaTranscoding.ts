export interface MediaFormats {
  /** Plays natively in the browsers we support. */
  supported: ReadonlySet<string>;
  /** Known to need a transcode. */
  requiresTranscoding: ReadonlySet<string>;
  /** May play, but transcoded for consistency. */
  partiallySupported: ReadonlySet<string>;
}

/** Known-supported plays as-is; supported/partial/unknown-same-family transcodes. */
export function needsMediaTranscoding(
  contentType: string | null | undefined,
  familyPrefix: "audio/" | "video/",
  formats: MediaFormats,
): boolean {
  if (!contentType) return false;
  if (formats.supported.has(contentType)) return false;
  if (formats.requiresTranscoding.has(contentType)) return true;
  if (formats.partiallySupported.has(contentType)) return true;
  return contentType.startsWith(familyPrefix);
}
