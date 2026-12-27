import { needsMediaTranscoding } from "@/lib/utils/mediaTranscoding";

/** Decodable natively by browsers - never transcoded. */
const BROWSER_SUPPORTED_FORMATS = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/x-m4a",
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
  "audio/ogg",
  "audio/vorbis",
]);

/** May work in some browsers; transcoded anyway for compatibility. */
const PARTIALLY_SUPPORTED_FORMATS = new Set(["audio/aiff", "audio/x-aiff"]);

/** Browsers cannot decode these at all. */
const TRANSCODING_FORMATS = new Set([
  "audio/flac",
  "audio/x-flac",
  "audio/x-ms-wma",
]);

const FORMATS = {
  supported: BROWSER_SUPPORTED_FORMATS,
  requiresTranscoding: TRANSCODING_FORMATS,
  partiallySupported: PARTIALLY_SUPPORTED_FORMATS,
} as const;

export function needsTranscoding(
  contentType: string | null | undefined,
): boolean {
  return needsMediaTranscoding(contentType, "audio/", FORMATS);
}

/** Always MP3 - the most widely supported browser format. */
export function targetTranscodeFormat(): {
  container: "mp3";
  audioCodec: "libmp3lame";
  mimeType: "audio/mpeg";
} {
  return {
    container: "mp3",
    audioCodec: "libmp3lame",
    mimeType: "audio/mpeg",
  };
}
