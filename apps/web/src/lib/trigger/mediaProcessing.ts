import fs from "fs/promises";
import { createReadStream } from "node:fs";
import os from "os";
import path from "path";
import { logger } from "@trigger.dev/sdk/v3";

import { and, db, eq } from "@hvelv/db";
import { DocumentVersion } from "@hvelv/db/schema";

import {
  moovBeforeMdat,
  needsFaststart,
  toFaststart,
} from "@/lib/ffmpeg/faststart";
import { computeMediaProgressRanges } from "@/lib/ffmpeg/progressRanges";
import { MAX_TRANSCODE_INPUT_BYTES } from "@/lib/ffmpeg/transcode";
import { streamS3ObjectToFile } from "@/lib/storage/download";
import { uploadStreamToS3 } from "@/lib/storage/upload";
import { targetForVersionRow } from "@/lib/storage/versionKey";
import { generateTranscodedFilePath } from "@/lib/utils/generateTranscodedPath";

import { updateStatus } from "./utils/status";

const S3_DOWNLOAD_TIMEOUT_MS = 15 * 60 * 1000;

export type MediaRunResult = {
  success: boolean;
  message: string;
  duration?: number | null | undefined;
  transcodedPath?: string | null | undefined;
};

type LoadedMediaVersion = NonNullable<
  Awaited<ReturnType<typeof loadMediaVersion>>
>;

async function loadMediaVersion(documentVersionId: string) {
  return db.query.DocumentVersion.findFirst({
    where: { id: documentVersionId },
    columns: {
      id: true,
      type: true,
      contentType: true,
      originalFilePath: true,
      storageType: true,
      fileSize: true,
      length: true,
      transcodedFilePath: true,
      processingStatus: true,
      bucket: true,
      region: true,
      provider: true,
      endpoint: true,
      credentialId: true,
      keyPrefix: true,
      forcePathStyle: true,
    },
    with: {
      document: {
        columns: {
          id: true,
          organizationId: true,
        },
      },
    },
  });
}

/** Per-kind differences for the shared pipeline. Everything else (load,
 * claim, download, duration/transcode/faststart orchestration, upload
 * fencing, completion) lives in runMediaProcessing so fixes land once. */
export interface MediaKindConfig {
  noun: "video" | "audio";
  tempPrefix: string;
  outputName: string;
  faststartName: string;
  faststartFallbackMime: string;
  isKind: (version: LoadedMediaVersion) => boolean;
  needsTranscoding: (contentType: string | null) => boolean;
  extractDuration: (inputPath: string) => Promise<number>;
  /** Probe metadata; also yields duration when durationFromMeta is set. */
  probeMeta: (inputPath: string) => Promise<unknown>;
  durationFromMeta?: ((meta: unknown) => number) | undefined;
  /** Audio extracts duration standalone even when transcoding (video takes
   * it from transcode metadata instead). */
  durationStandaloneWhenTranscoding: boolean;
  transcode: (
    inputPath: string,
    outputPath: string,
    meta: unknown,
  ) => Promise<{ command: string }>;
  targetFormat: () => { mimeType: string };
}

export async function runMediaProcessing(
  config: MediaKindConfig,
  documentVersionId: string,
): Promise<MediaRunResult> {
  const { noun } = config;
  const Noun = noun === "video" ? "Video" : "Audio";
  const tag = `[process-${noun}]`;

  updateStatus({ progress: 0, text: "Initializing..." });
  logger.info(
    `${tag} Starting processing for document version: ${documentVersionId}`,
  );

  const documentVersion: LoadedMediaVersion | undefined =
    await loadMediaVersion(documentVersionId);

  if (!documentVersion) {
    logger.error(`${tag} Document version not found: ${documentVersionId}`);
    throw new Error(`Document version not found: ${documentVersionId}`);
  }

  // Source read + transcoded write follow the version's creation-time
  // stamp, never current org config (destination may have rotated).
  const stampedTarget = targetForVersionRow(documentVersion);

  if (!config.isKind(documentVersion)) {
    logger.info(`${tag} Skipping non-${noun} document: ${documentVersionId}`);
    updateStatus({ progress: 100, text: `Skipped: Not a ${noun} document` });
    return { success: true, message: `Skipped: Not a ${noun} document` };
  }

  if (!documentVersion.originalFilePath) {
    // Terminal: no bytes will ever arrive. Mark + exhaust attempts so no
    // retry path can reclaim it; throwing would loop forever pre-claim.
    const { markVersionFailed } =
      await import("@/features/documents/server/versions/queueVersionProcessing");
    await markVersionFailed(
      documentVersionId,
      new Error(`No file path for document version: ${documentVersionId}`),
      undefined,
      { terminal: true },
    );
    return { success: false, message: "Failed: missing original file path" };
  }
  const originalFilePath = documentVersion.originalFilePath;

  const needsDuration =
    documentVersion.length === null || documentVersion.length === 0;
  const shouldTranscode =
    !documentVersion.transcodedFilePath &&
    config.needsTranscoding(documentVersion.contentType);
  const shouldFaststart =
    !documentVersion.transcodedFilePath &&
    !shouldTranscode &&
    needsFaststart(documentVersion.contentType);

  if (!needsDuration && !shouldTranscode && !shouldFaststart) {
    logger.info(
      `${tag} ${noun} already processed (duration: ${documentVersion.length}s, transcoded: ${documentVersion.transcodedFilePath ? "yes" : "no"})`,
    );
    updateStatus({ progress: 100, text: "Already processed" });
    return {
      success: true,
      message: `${Noun} already processed`,
      duration: documentVersion.length,
      transcodedPath: documentVersion.transcodedFilePath,
    };
  }

  const { claimVersionForProcessing } =
    await import("@/features/documents/server/versions/queueVersionProcessing");
  const claimedAttempt = await claimVersionForProcessing(documentVersionId);
  if (claimedAttempt == null) {
    logger.info(
      `${tag} Skipping duplicate run for document version: ${documentVersionId}`,
    );
    return { success: true, message: "Skipped: duplicate run" };
  }

  const tempDirectory = await fs.mkdtemp(
    path.join(os.tmpdir(), config.tempPrefix),
  );
  const inputPath = path.join(tempDirectory, "input");
  const outputPath = path.join(tempDirectory, config.outputName);
  const faststartPath = path.join(tempDirectory, config.faststartName);

  let duration: number | undefined;
  const derived = { path: null as string | null };

  const progressRanges = computeMediaProgressRanges(
    needsDuration,
    shouldTranscode,
    shouldFaststart,
  );

  const persistDuration = async (value: number) => {
    duration = value;
    await db
      .update(DocumentVersion)
      .set({ length: value })
      .where(
        and(
          eq(DocumentVersion.id, documentVersionId),
          eq(DocumentVersion.processingAttempts, claimedAttempt),
          eq(DocumentVersion.processingStatus, "PROCESSING"),
        ),
      );
    logger.info(`${tag} Extracted duration: ${value}s`);
  };

  /** Uploads a derived file only while this run still holds the claim. */
  const uploadDerived = async (
    producedPath: string,
    contentType: string,
  ): Promise<MediaRunResult | null> => {
    derived.path = generateTranscodedFilePath(
      originalFilePath,
      documentVersion.storageType,
      documentVersion.document.organizationId,
      documentVersion.document.id,
    );
    // Superseded zombie: don't overwrite the winner's derived object.
    const { isVersionClaimHeld } =
      await import("@/features/documents/server/versions/queueVersionProcessing");
    if (!(await isVersionClaimHeld(documentVersionId, claimedAttempt))) {
      return {
        success: true,
        message: "Skipped: claim superseded",
        duration: duration ?? documentVersion.length,
        transcodedPath: derived.path,
      };
    }
    await uploadStreamToS3({
      filePath: derived.path,
      readStream: createReadStream(producedPath),
      contentType,
      organizationId: documentVersion.document.organizationId,
      target: stampedTarget,
    });
    return null;
  };

  try {
    updateStatus({
      progress: progressRanges.download.start,
      text: `Downloading ${noun}...`,
    });
    logger.info(`${tag} Downloading ${noun} from storage: ${originalFilePath}`);

    // Stream straight to disk: the media is never held in memory.
    const downloadedBytes = await streamS3ObjectToFile({
      filePath: originalFilePath,
      organizationId: documentVersion.document.organizationId,
      destinationPath: inputPath,
      timeoutMs: S3_DOWNLOAD_TIMEOUT_MS,
      target: stampedTarget,
    });
    logger.info(`${tag} Downloaded ${downloadedBytes} bytes to ${inputPath}`);
    updateStatus({
      progress: progressRanges.download.end,
      text: `${noun} downloaded`,
    });

    const standaloneDuration = config.durationStandaloneWhenTranscoding
      ? needsDuration
      : needsDuration && !shouldTranscode;
    if (standaloneDuration && progressRanges.duration) {
      updateStatus({
        progress: progressRanges.duration.start,
        text: `Extracting ${noun} duration...`,
      });
      await persistDuration(await config.extractDuration(inputPath));
      updateStatus({
        progress: progressRanges.duration.end,
        text: "Duration extracted",
      });
    }

    if (shouldTranscode && progressRanges.transcode) {
      if (
        documentVersion.fileSize &&
        documentVersion.fileSize > MAX_TRANSCODE_INPUT_BYTES
      ) {
        logger.info(
          `${tag} File size (${documentVersion.fileSize / 1024 / 1024}MB) exceeds limit, skipping transcoding`,
        );
        updateStatus({ progress: 90, text: "File too large for transcoding" });
      } else {
        const transcodeStart = progressRanges.transcode.start;
        const transcodeRange = progressRanges.transcode.end - transcodeStart;

        updateStatus({
          progress: transcodeStart + transcodeRange * 0.1,
          text: `Extracting ${noun} metadata...`,
        });
        const metadata = await config.probeMeta(inputPath);
        if (needsDuration && config.durationFromMeta) {
          await persistDuration(config.durationFromMeta(metadata));
        }

        updateStatus({
          progress: transcodeStart + transcodeRange * 0.3,
          text: `Transcoding ${noun}...`,
        });
        logger.info(
          `${tag} ${noun} metadata:`,
          metadata as Record<string, unknown>,
        );
        const targetFormat = config.targetFormat();
        const { command } = await config.transcode(
          inputPath,
          outputPath,
          metadata,
        );
        logger.info(`${tag} FFmpeg completed:`, { command });

        updateStatus({
          progress: transcodeStart + transcodeRange * 0.8,
          text: `Uploading transcoded ${noun}...`,
        });
        const transcodedFileSize = (await fs.stat(outputPath)).size;
        logger.info(
          `${tag} Transcoding complete. Original: ${documentVersion.fileSize} bytes, Transcoded: ${transcodedFileSize} bytes`,
        );
        const superseded = await uploadDerived(
          outputPath,
          targetFormat.mimeType,
        );
        if (superseded) return superseded;
        logger.info(
          `${tag} Uploaded transcoded ${noun} to S3: ${derived.path}`,
        );
        updateStatus({
          progress: progressRanges.transcode.end,
          text: "Transcoding complete",
        });
      }
    } else if (!shouldTranscode) {
      logger.info(
        `${tag} ${noun} format is browser-compatible, no transcoding needed`,
      );
    }

    if (shouldFaststart && progressRanges.faststart) {
      const faststartStart = progressRanges.faststart.start;
      const faststartRange = progressRanges.faststart.end - faststartStart;

      updateStatus({
        progress: faststartStart + faststartRange * 0.1,
        text: `Checking ${noun} layout for fast start...`,
      });
      const moovFirst = await moovBeforeMdat(inputPath);

      if (moovFirst === false) {
        updateStatus({
          progress: faststartStart + faststartRange * 0.3,
          text: `Reordering ${noun} for fast start...`,
        });
        logger.info(`${tag} moov atom is after mdat, remuxing for fast start`);
        const { command } = await toFaststart(inputPath, faststartPath);
        logger.info(`${tag} FFmpeg faststart remux completed: ${command}`);

        updateStatus({
          progress: faststartStart + faststartRange * 0.7,
          text: `Uploading fast-start ${noun}...`,
        });
        const faststartFileSize = (await fs.stat(faststartPath)).size;
        logger.info(
          `${tag} Faststart complete. Original: ${documentVersion.fileSize} bytes, Remuxed: ${faststartFileSize} bytes`,
        );
        const superseded = await uploadDerived(
          faststartPath,
          documentVersion.contentType ?? config.faststartFallbackMime,
        );
        if (superseded) return superseded;
        logger.info(
          `${tag} Uploaded fast-start ${noun} to S3: ${derived.path}`,
        );
        updateStatus({
          progress: progressRanges.faststart.end,
          text: "Fast-start complete",
        });
      } else {
        logger.info(
          `${tag} ${noun} already fast-start friendly (moov before mdat), skipping remux`,
        );
        updateStatus({
          progress: progressRanges.faststart.end,
          text: `${noun} already fast-start friendly`,
        });
      }
    }

    updateStatus({ progress: 95, text: "Saving results..." });
    const { markVersionCompleted } =
      await import("@/features/documents/server/versions/queueVersionProcessing");
    await markVersionCompleted(
      documentVersionId,
      derived.path ? { transcodedFilePath: derived.path } : {},
      claimedAttempt,
    );
    logger.info(
      `${tag} Successfully processed ${noun} for document version ${documentVersionId}`,
    );
    updateStatus({ progress: 100, text: "Complete" });

    return {
      success: true,
      message: `${Noun} processed successfully`,
      duration: duration ?? documentVersion.length,
      transcodedPath: derived.path,
    };
  } catch (error) {
    logger.error(
      `${tag} Error processing ${noun}: ${error instanceof Error ? error.message : "Unknown error"}`,
    );
    const { markVersionFailed } =
      await import("@/features/documents/server/versions/queueVersionProcessing");
    await markVersionFailed(documentVersionId, error, claimedAttempt);
    throw error;
  } finally {
    try {
      await fs.rm(tempDirectory, { recursive: true });
      logger.info(`${tag} Cleaned up temporary directory: ${tempDirectory}`);
    } catch (cleanupError) {
      logger.warn(
        `${tag} Failed to clean up temp directory: ${cleanupError instanceof Error ? cleanupError.message : "Unknown error"}`,
      );
    }
  }
}
