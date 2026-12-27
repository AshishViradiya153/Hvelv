import type { UnzipJobStatus } from "./types";

export type AutoUnzipStage =
  | "idle"
  | "selecting"
  | "validating"
  | "uploading"
  | "uploaded"
  | "extracting"
  | "completed"
  | "partial"
  | "failed"
  | "cancelled";

type UnzipJobView = {
  status: UnzipJobStatus;
  totalEntries: number;
  extractedFiles: number;
} | null;

type UnzipProgressView = {
  totalEntries: number;
  extractedFiles: number;
  bytesExtracted?: number | undefined;
  declaredTotalBytes?: number | undefined;
} | null;

/** Byte-based progress when declared sizes are known, count-based otherwise. */
export function extractionPercent(job: UnzipProgressView): number {
  if (!job) return 0;
  if (job.declaredTotalBytes != null && job.declaredTotalBytes > 0) {
    return Math.min(
      100,
      Math.round(((job.bytesExtracted ?? 0) / job.declaredTotalBytes) * 100),
    );
  }
  if (job.totalEntries > 0) {
    return Math.min(
      100,
      Math.round((job.extractedFiles / job.totalEntries) * 100),
    );
  }
  return 0;
}

export function stageFromJob(job: UnzipJobView): AutoUnzipStage {
  // No state means the job could not be read (missing/inaccessible) — that is
  // a failure to display, not a user cancellation.
  if (!job) return "failed";
  switch (job.status) {
    case "QUEUED":
    case "RUNNING":
      return "extracting";
    case "COMPLETED":
      return "completed";
    case "PARTIAL":
      return "partial";
    case "FAILED":
      return "failed";
    case "CANCELLED":
      return "cancelled";
    default:
      return "failed";
  }
}
