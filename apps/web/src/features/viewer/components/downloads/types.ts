"use client";

import { z } from "zod";

import { BULK_DOWNLOAD_ARCHIVE_STATUS_VALUES } from "@hvelv/db/enums";

export type { DownloadJob } from "./downloadJob";
export { isDownloadActive } from "./downloadJob";

/** Shared polling policy for every downloads surface. */
export const DOWNLOAD_POLL_ACTIVE_MS = 3_000;
export const DOWNLOAD_POLL_ERROR_MS = 10_000;
export const DOWNLOAD_MAX_ERROR_POLLS = 12;

export const downloadJobSchema = z.object({
  id: z.string(),
  status: z.enum(BULK_DOWNLOAD_ARCHIVE_STATUS_VALUES),
  dataroomId: z.string().nullable(),
  fileName: z.string().nullable(),
  fileCount: z.number().nullable(),
  processedItems: z.number().nullable().optional(),
  totalItems: z.number().nullable().optional(),
  progressPct: z.number().nullable().optional(),
  accessExpiresAt: z.string(),
  createdAt: z.string(),
  failureCode: z.string().nullable(),
  isOwner: z.boolean().optional(),
  isPersonal: z.boolean().optional(),
});

export type DownloadOptions = {
  emailOptIn: boolean;
};
