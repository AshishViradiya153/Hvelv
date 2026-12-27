import { ffprobe, MEDIA_PROTOCOL_ALLOWLIST } from "./init";
import { spawnCmd } from "./spawn";

interface Stream {
  codec_type?: string | undefined;
  duration?: string | undefined;
  sample_rate?: string | undefined;
  channels?: number | undefined;
  width?: number | undefined;
  height?: number | undefined;
  r_frame_rate?: string | undefined;
  avg_frame_rate?: string | undefined;
}

interface Probe {
  streams: Stream[];
  format: { duration?: string | undefined };
}

function fps(rate: string | undefined): number {
  if (!rate) return 0;
  const [n, d] = rate.split("/").map(Number);
  if (!n || !d) return 0;
  return n / d;
}

function durationSeconds(format: Probe["format"], stream: Stream): number {
  const seconds = Number(format.duration ?? stream.duration);
  if (!Number.isFinite(seconds) || seconds <= 0) {
    throw new Error("Invalid media duration");
  }
  return Math.round(seconds);
}

async function probe(file: string): Promise<Probe> {
  const { stdout } = await spawnCmd(
    ffprobe(),
    [
      "-v",
      "error",
      "-print_format",
      "json",
      "-show_format",
      "-show_streams",
      "-protocol_whitelist",
      MEDIA_PROTOCOL_ALLOWLIST,
      file,
    ],
    "ffprobe",
    { timeoutMs: 60_000 },
  );

  const parsed = JSON.parse(stdout) as Probe | null;
  if (!parsed || !Array.isArray(parsed.streams)) {
    throw new Error("ffprobe returned malformed output");
  }
  return parsed;
}

function audioStream(result: Probe): Stream {
  const stream = result.streams.find((s) => s.codec_type === "audio");
  if (!stream) throw new Error("No audio stream found");
  return stream;
}

function videoStream(result: Probe): Stream {
  const stream = result.streams.find((s) => s.codec_type === "video");
  if (!stream) throw new Error("No video stream found");
  return stream;
}

export async function audioDuration(file: string): Promise<number> {
  const result = await probe(file);
  return durationSeconds(result.format, audioStream(result));
}

export async function videoDuration(file: string): Promise<number> {
  const result = await probe(file);
  return durationSeconds(result.format, videoStream(result));
}

export async function audioMeta(file: string): Promise<{
  duration: number;
  sampleRate: number;
  channels: number;
}> {
  const result = await probe(file);
  const stream = audioStream(result);

  return {
    duration: Math.round(Number(result.format.duration) || 0),
    sampleRate: Number(stream.sample_rate) || 44100,
    channels: stream.channels || 2,
  };
}

export async function videoMeta(file: string): Promise<{
  width: number;
  height: number;
  fps: number;
  duration: number;
}> {
  const result = await probe(file);
  const stream = videoStream(result);

  return {
    width: stream.width || 1920,
    height: stream.height || 1080,
    fps: fps(stream.r_frame_rate || stream.avg_frame_rate),
    duration: Math.round(Number(result.format.duration) || 0),
  };
}
