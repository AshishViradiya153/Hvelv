import { task } from "@trigger.dev/sdk/v3";

import { initFfmpeg } from "@/lib/ffmpeg/init";
import { audioDuration, audioMeta } from "@/lib/ffmpeg/probe";
import { toMp3 } from "@/lib/ffmpeg/transcode";
import {
  needsTranscoding,
  targetTranscodeFormat,
} from "@/lib/utils/audioTranscoding";

import { runMediaProcessing, type MediaKindConfig } from "./mediaProcessing";

const TASK_MAX_DURATION_SEC = 30 * 60;

const audioConfig: MediaKindConfig = {
  noun: "audio",
  tempPrefix: "audio-",
  outputName: "output.mp3",
  faststartName: "faststart.m4a",
  faststartFallbackMime: "audio/mp4",
  isKind: (version) =>
    version.type === "audio" ||
    version.contentType?.startsWith("audio/") === true,
  needsTranscoding,
  extractDuration: audioDuration,
  probeMeta: audioMeta,
  durationStandaloneWhenTranscoding: true,
  transcode: (inputPath, outputPath) => toMp3(inputPath, outputPath),
  targetFormat: targetTranscodeFormat,
};

/** One task, not three, so the source is downloaded once and progress stays unified. */
export const processAudio = task({
  id: "process-audio",
  maxDuration: TASK_MAX_DURATION_SEC,
  retry: {
    maxAttempts: 3,
    minTimeoutInMs: 1000,
    maxTimeoutInMs: 10000,
    factor: 2,
    randomize: true,
  },
  run: async (payload: { documentVersionId: string }) => {
    initFfmpeg("process-audio");
    return runMediaProcessing(audioConfig, payload.documentVersionId);
  },
});
