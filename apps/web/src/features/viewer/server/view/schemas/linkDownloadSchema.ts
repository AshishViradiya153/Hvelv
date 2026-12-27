import "server-only";

import { z } from "zod";

import {
  dataroomIdSchema,
  documentIdSchema,
  folderIdSchema,
  linkIdSchema,
} from "@hvelv/shared/lib/ids";

const DOWNLOAD_ACTION_ID = /^[A-Za-z0-9_-]{1,128}$/;

const downloadActionIdSchema = z.string().regex(DOWNLOAD_ACTION_ID);

const linkDownloadSchema = z.object({
  linkId: linkIdSchema.optional(),
  viewId: z.string().optional(),
  documentId: documentIdSchema.optional(),
  assetToken: z.string().optional(),
  downloadActionId: downloadActionIdSchema,
  eventTime: z.number().int().nonnegative().optional(),
});

const bulkDownloadSchema = z.object({
  linkId: linkIdSchema.optional(),
  viewId: z.string().optional(),
  notifyEmail: z.string().nullable().optional(),
  assetToken: z.string().optional(),
  emailOptIn: z.boolean().optional(),
});

const roomFolderDownloadSchema = z.object({
  linkId: linkIdSchema.optional(),
  viewId: z.string().optional(),
  folderId: folderIdSchema.optional(),
  dataRoomId: dataroomIdSchema.optional(),
  notifyEmail: z.string().nullable().optional(),
  assetToken: z.string().optional(),
  emailOptIn: z.boolean().optional(),
});

const indexFileSchema = z.object({
  linkId: linkIdSchema.optional(),
  viewId: z.string().optional(),
  assetToken: z.string().optional(),
  format: z.unknown().optional(),
  columns: z.unknown().optional(),
});

type Parsed<T> = { ok: true; data: T } | { ok: false; error: string };

function parse<T>(schema: z.ZodType<T>, body: unknown): Parsed<T> {
  const res = schema.safeParse(body);
  if (res.success) return { ok: true, data: res.data };
  return {
    ok: false,
    error: res.error.issues[0]?.message ?? "Invalid input",
  };
}

export function parseDownloadActionId(
  value: string | null | undefined,
): string | undefined {
  if (!value || !DOWNLOAD_ACTION_ID.test(value)) return undefined;
  return value;
}

export function parseEventTime(
  value: string | null | undefined,
): number | undefined {
  if (!value || !/^\d{1,16}$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : undefined;
}

export const parseLinkDownload = (body: unknown) =>
  parse(linkDownloadSchema, body);
export const parseBulkDownload = (body: unknown) =>
  parse(bulkDownloadSchema, body);
export const parseDataroomFolderDownload = (body: unknown) =>
  parse(roomFolderDownloadSchema, body);
export const parseIndexFile = (body: unknown) => parse(indexFileSchema, body);
