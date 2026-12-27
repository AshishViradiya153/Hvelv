import "server-only";

import { accessSync, constants, statSync } from "node:fs";
import path from "node:path";

import { env } from "@/lib/env";

export const MEDIA_PROTOCOL_ALLOWLIST = "file,crypto,data";

/** Common install locations not always present in a worker's PATH. */
const FALLBACK_DIRS = [
  "/opt/homebrew/bin",
  "/usr/local/bin",
  "/usr/bin",
  "/bin",
];

function isExecutableFile(binPath: string): boolean {
  try {
    if (!statSync(binPath).isFile()) return false;
    accessSync(binPath, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function findBin(
  envVar: string | undefined,
  name: "ffmpeg" | "ffprobe",
): string | undefined {
  if (envVar && isExecutableFile(envVar)) return envVar;

  const dirs = (process.env["PATH"] ?? "")
    ["split"](path.delimiter)
    ["filter"](Boolean);
  for (const dir of [...dirs, ...FALLBACK_DIRS]) {
    const candidate = path.join(dir, name);
    if (isExecutableFile(candidate)) return candidate;
  }
  return undefined;
}

function missing(ctx: string, name: string, envName: string): Error {
  return new Error(
    `[${ctx}] ${name} not found. Install FFmpeg or set ${envName}. ` +
      "In production the Trigger.dev ffmpeg extension sets it.",
  );
}

let ffmpegBin: string | undefined;
let ffprobeBin: string | undefined;

export function ffmpeg(): string {
  if (!ffmpegBin) {
    throw new Error("FFmpeg not initialized. Call initFfmpeg() first.");
  }
  return ffmpegBin;
}

export function ffprobe(): string {
  if (!ffprobeBin) {
    throw new Error("FFprobe not initialized. Call initFfmpeg() first.");
  }
  return ffprobeBin;
}

export function initFfmpeg(ctx: string): void {
  ffmpegBin = findBin(env.FFMPEG_PATH, "ffmpeg");
  ffprobeBin = findBin(env.FFPROBE_PATH, "ffprobe");

  if (!ffmpegBin) throw missing(ctx, "FFmpeg", "FFMPEG_PATH");
  if (!ffprobeBin) throw missing(ctx, "FFprobe", "FFPROBE_PATH");
}
