import { needsMediaTranscoding } from "@/lib/utils/mediaTranscoding";

const BROWSER_SUPPORTED_FORMATS = new Set([
  "video/mp4", // H.264
  "video/webm", // VP8/VP9
  "video/ogg", // Theora
]);

/** May work in some browsers; transcoded anyway for compatibility. */
const PARTIALLY_SUPPORTED_FORMATS = new Set([
  "video/quicktime",
  "video/x-m4v",
  "video/x-matroska",
]);

const TRANSCODING_FORMATS = new Set([
  "video/3gpp",
  "video/3gpp2",
  "video/x-ms-asf",
  "video/x-msvideo",
  "video/x-dv",
  "video/mp2t",
  "video/mpeg",
  "video/vnd.rn-realvideo",
  "video/dvd",
  "video/x-ms-wmv",
]);

const FORMATS = {
  supported: BROWSER_SUPPORTED_FORMATS,
  requiresTranscoding: TRANSCODING_FORMATS,
  partiallySupported: PARTIALLY_SUPPORTED_FORMATS,
} as const;

export function needsTranscoding(
  contentType: string | null | undefined,
): boolean {
  return needsMediaTranscoding(contentType, "video/", FORMATS);
}

/** Always H.264/AAC in MP4 for maximum browser compatibility. */
export function targetTranscodeFormat(): {
  container: "mp4";
  videoCodec: "libx264";
  audioCodec: "aac";
  mimeType: "video/mp4";
} {
  return {
    container: "mp4",
    videoCodec: "libx264",
    audioCodec: "aac",
    mimeType: "video/mp4",
  };
}
