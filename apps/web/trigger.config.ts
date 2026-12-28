import { esbuildPlugin } from "@trigger.dev/build/extensions";
import { additionalFiles, ffmpeg } from "@trigger.dev/build/extensions/core";
import { defineConfig } from "@trigger.dev/sdk/v3";
import { pluginLinguiMacro } from "esbuild-plugin-lingui-macro";

const projectId = process.env["TRIGGER_PROJECT_ID"];
if (!projectId) throw new Error("TRIGGER_PROJECT_ID is required");

export default defineConfig({
  runtime: "node-22",
  project: projectId,
  dirs: ["./src/lib/trigger"],
  maxDuration: 3600,
  retries: {
    enabledInDev: false,
    default: {
      maxAttempts: 3,
      minTimeoutInMs: 1000,
      maxTimeoutInMs: 10000,
      factor: 2,
      randomize: true,
    },
  },
  build: {
    external: [
      "mupdf",
      "@node-rs/argon2",
      "sharp",
      "@babel/preset-typescript",
      "@babel/preset-typescript/*",
    ],
    extensions: [
      esbuildPlugin(pluginLinguiMacro()),
      additionalFiles({
        files: ["node_modules/mupdf/**"],
      }),
      ffmpeg({ version: "7" }), // Static build; sets FFMPEG_PATH and FFPROBE_PATH
    ],
  },
});
