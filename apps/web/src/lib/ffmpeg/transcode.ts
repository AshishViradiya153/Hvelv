import { targetTranscodeFormat as audioFormat } from "@/lib/utils/audioTranscoding";
import { targetTranscodeFormat as videoFormat } from "@/lib/utils/videoTranscoding";

import { ffmpeg, MEDIA_PROTOCOL_ALLOWLIST } from "./init";
import { spawnCmd } from "./spawn";

/** Skip transcoding above this size to avoid worker timeouts. */
export const MAX_TRANSCODE_INPUT_BYTES = 500 * 1024 * 1024;

export async function toMp3(
  input: string,
  output: string,
): Promise<{ command: string }> {
  const format = audioFormat();
  const args = [
    "-y",
    "-protocol_whitelist",
    MEDIA_PROTOCOL_ALLOWLIST,
    "-i",
    input,
    "-c:a",
    format.audioCodec,
    // VBR quality 2 (~190–245 kbps) for libmp3lame. Do NOT pair with -b:a:
    // they contradict each other for libmp3lame and the last one wins.
    "-q:a",
    "2",
    "-ar",
    "44100",
    "-ac",
    "2",
    output,
  ];

  await spawnCmd(ffmpeg(), args, "ffmpeg");

  return { command: `ffmpeg ${args.join(" ")}` };
}

export async function toMp4(
  input: string,
  output: string,
  meta: {
    width: number;
    height: number;
    fps: number;
  },
): Promise<{ command: string }> {
  const format = videoFormat();
  // fps 0 means the probe had no usable rate; `-g 0` would force all-intra.
  const gop = meta.fps > 0 ? Math.round(meta.fps * 2) : 0;
  const scale = meta.width > 1920 ? ["-vf", "scale=1920:-2"] : [];

  // CRF 23 with a VBV cap bounds streaming bitrate spikes; `veryfast` is
  // ~3-5x quicker than `medium` at negligible web quality loss.
  const args = [
    "-y",
    "-protocol_whitelist",
    MEDIA_PROTOCOL_ALLOWLIST,
    "-i",
    input,
    ...scale,
    "-c:v",
    format.videoCodec,
    "-profile:v",
    "high",
    "-level:v",
    "4.1",
    // Most source files are yuv420p; forcing it guarantees decode everywhere
    // (Safari rejects yuv444, and players fall back poorly otherwise).
    "-pix_fmt",
    "yuv420p",
    "-crf",
    "23",
    "-maxrate",
    "6000k",
    "-bufsize",
    "12000k",
    "-preset",
    "veryfast",
    // Normalize to a constant frame rate so seeking and A/V sync are exact (VFR sources cause drift
    // across players). Only when probe yields a sane fps; `-r 0` would corrupt output otherwise.
    ...(meta.fps > 0 ? ["-r", String(meta.fps)] : []),
    "-fps_mode",
    "cfr",
    "-c:a",
    format.audioCodec,
    "-ar",
    "48000",
    "-b:a",
    "128k",
    ...(gop > 0
      ? ["-g", String(gop), "-keyint_min", String(gop), "-sc_threshold", "0"]
      : []),
    "-movflags",
    "+faststart",
    output,
  ];

  await spawnCmd(ffmpeg(), args, "ffmpeg");

  return { command: `ffmpeg ${args.join(" ")}` };
}
