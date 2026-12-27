import { task } from "@trigger.dev/sdk/v3";

import { initFfmpeg } from "@/lib/ffmpeg/init";
import { videoDuration, videoMeta } from "@/lib/ffmpeg/probe";
import { toMp4 } from "@/lib/ffmpeg/transcode";
import {
  needsTranscoding,
  targetTranscodeFormat,
} from "@/lib/utils/videoTranscoding";

import { runMediaProcessing, type MediaKindConfig } from "./mediaProcessing";

const TASK_MAX_DURATION_SEC = 30 * 60;

const videoConfig: MediaKindConfig = {
  noun: "video",
  tempPrefix: "video-",
  outputName: "output.mp4",
  faststartName: "faststart.mp4",
  faststartFallbackMime: "video/mp4",
  isKind: (version) =>
    version.type === "video" ||
    version.contentType?.startsWith("video/") === true,
  needsTranscoding,
  extractDuration: videoDuration,
  probeMeta: videoMeta,
  durationFromMeta: (meta) => (meta as { duration: number }).duration,
  durationStandaloneWhenTranscoding: false,
  transcode: (inputPath, outputPath, meta) =>
    toMp4(inputPath, outputPath, meta as Awaited<ReturnType<typeof videoMeta>>),
  targetFormat: targetTranscodeFormat,
};

/** Remuxes browser-native MP4s so moov precedes mdat (fast start). */
export const processVideo = task({
  id: "process-video",
  maxDuration: TASK_MAX_DURATION_SEC,
  retry: {
    maxAttempts: 3,
    minTimeoutInMs: 1000,
    maxTimeoutInMs: 10000,
    factor: 2,
    randomize: true,
  },
  run: async (payload: { documentVersionId: string }) => {
    initFfmpeg("process-video");
    return runMediaProcessing(videoConfig, payload.documentVersionId);
  },
});
