import type { BulkDownloadArchiveStatus } from "@hvelv/db/enums";

type DownloadStatus = BulkDownloadArchiveStatus;

export type DownloadJob = {
  id: string;
  status: DownloadStatus;
  dataroomId: string | null;
  fileName: string | null;
  fileCount: number | null;
  processedItems?: number | null | undefined;
  totalItems?: number | null | undefined;
  progressPct?: number | null | undefined;
  accessExpiresAt: string;
  createdAt: string;
  failureCode: string | null;
  isOwner?: boolean | undefined;
  isPersonal?: boolean | undefined;
};

const TERMINAL_STATUSES: DownloadStatus[] = [
  "COMPLETED",
  "FAILED",
  "CANCELLED",
  "EXPIRED",
  "REVOKED",
];

export function isDownloadActive(pick: Pick<DownloadJob, "status">): boolean {
  return !TERMINAL_STATUSES.includes(pick.status);
}

/** Flatten cursor pages, keeping the first occurrence of each job: a polled
 *  page can overlap the next cursor page without duplicating rows. */
export function mergeDownloadRows(
  pages: readonly (readonly DownloadJob[])[],
): DownloadJob[] {
  const seen = new Set<string>();
  const rows: DownloadJob[] = [];
  for (const page of pages) {
    for (const row of page) {
      if (seen.has(row.id)) continue;
      seen.add(row.id);
      rows.push(row);
    }
  }
  return rows;
}
