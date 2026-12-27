import "server-only";

import type { JsonObject } from "@/lib/types/jsonValue";

import { UNZIP_SUMMARY_ITEM_CAP } from "./limits";
import type { UnzipJobState, UnzipSummaryEntry } from "./types";

const UNZIP_METADATA_KEY = "unzip";
/** Cancel flag lives outside metadata.unzip so merges can't clobber it. */
const UNZIP_CANCEL_KEY = "unzipCancel";

export function seedUnzipState(
  dataRoomId: string | null = null,
): UnzipJobState {
  const now = new Date().toISOString();
  return {
    status: "QUEUED",
    totalEntries: 0,
    extractedFiles: 0,
    skippedFiles: 0,
    failedFiles: 0,
    bytesExtracted: 0,
    declaredTotalBytes: 0,
    skipped: [],
    failed: [],
    error: null,
    startedAt: null,
    updatedAt: now,
    completedAt: null,
    createdFolderIds: [],
    dataRoomId,
  };
}

export function readUnzipState(metadata: unknown): UnzipJobState | null {
  if (!metadata || typeof metadata !== "object") return null;
  const unzip = (metadata as JsonObject)[UNZIP_METADATA_KEY];
  if (!unzip || typeof unzip !== "object") return null;
  const state = unzip as UnzipJobState;
  // Bytes fields are sums; a missing/non-finite value must not poison progress math.
  return {
    ...state,
    declaredTotalBytes: Number.isFinite(state.declaredTotalBytes)
      ? state.declaredTotalBytes
      : 0,
  };
}

export function readUnzipCancelled(metadata: unknown): boolean {
  if (!metadata || typeof metadata !== "object") return false;
  return (metadata as JsonObject)[UNZIP_CANCEL_KEY] === true;
}

export type JobProgress = {
  totalEntries: number;
  extractedFiles: number;
  skippedFiles: number;
  failedFiles: number;
  bytesExtracted: number;
  declaredTotalBytes: number;
  skipped: UnzipSummaryEntry[];
  failed: UnzipSummaryEntry[];
};

export function progressPatch(progress: JobProgress): Partial<UnzipJobState> {
  return {
    totalEntries: progress.totalEntries,
    extractedFiles: progress.extractedFiles,
    skippedFiles: progress.skippedFiles,
    failedFiles: progress.failedFiles,
    bytesExtracted: progress.bytesExtracted,
    declaredTotalBytes: progress.declaredTotalBytes,
    skipped: progress.skipped.slice(-UNZIP_SUMMARY_ITEM_CAP),
    failed: progress.failed.slice(-UNZIP_SUMMARY_ITEM_CAP),
  };
}
