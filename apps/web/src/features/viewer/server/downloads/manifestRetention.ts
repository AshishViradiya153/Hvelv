/** Retention rules for the immutable export manifest stored on a download
 *  row. Rows stay forever (history/audit); only the unbounded manifest payload
 *  is dropped once nothing can read it any more. */

/** Terminal statuses: the row can no longer produce a new artifact. */
export const TERMINAL_DOWNLOAD_STATUSES = [
  "COMPLETED",
  "FAILED",
  "CANCELLED",
  "REVOKED",
  "EXPIRED",
] as const;

/** Re-create reads the manifest after the artifact window (failed, cancelled,
 *  revoked or expired exports can be recreated), so keep it for one maximum
 *  artifact lifetime past expiry before clearing it. */
export const MANIFEST_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export function manifestPurgeCutoff(now: Date): Date {
  return new Date(now.getTime() - MANIFEST_RETENTION_MS);
}
