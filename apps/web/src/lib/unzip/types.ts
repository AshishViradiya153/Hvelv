import "server-only";

export type UnzipJobStatus =
  "QUEUED" | "RUNNING" | "COMPLETED" | "PARTIAL" | "FAILED" | "CANCELLED";

/** Statuses after which a job never transitions again. Keep the SQL literal in state.ts in sync. */
const UNZIP_TERMINAL_STATUSES: readonly UnzipJobStatus[] = [
  "COMPLETED",
  "PARTIAL",
  "FAILED",
  "CANCELLED",
];

export function isTerminalUnzipStatus(status: UnzipJobStatus): boolean {
  return UNZIP_TERMINAL_STATUSES.includes(status);
}

export type UnzipSummaryEntry = { path: string; reason: string };

export type UnzipJobState = {
  status: UnzipJobStatus;
  totalEntries: number;
  extractedFiles: number;
  skippedFiles: number;
  failedFiles: number;
  bytesExtracted: number;
  /** Sum of declared uncompressed sizes of extractable entries; 0 when unknown (streaming sizes). */
  declaredTotalBytes: number;
  skipped: UnzipSummaryEntry[];
  failed: UnzipSummaryEntry[];
  error: string | null;
  startedAt: string | null;
  updatedAt: string;
  completedAt: string | null;
  createdFolderIds?: string[];
  dataRoomId?: string | null;
};
