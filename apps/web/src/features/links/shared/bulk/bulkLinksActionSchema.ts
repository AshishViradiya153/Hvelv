import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { z } from "zod";

import type { ViewerManagePerm } from "@hvelv/db/enums";
import { ACCESS_LIST_MAX_LENGTH } from "@hvelv/shared/api/schemas/v1-writes";
import { MAX_BULK_LINK_ROWS } from "@hvelv/shared/lib/parseLinkCsv";

const MANAGE_PERMS = [
  "replace",
  "version",
  "delete",
] as const satisfies readonly ViewerManagePerm[];

const rowInputSchema = z.object({
  rowIndex: z.number().int().nonnegative().max(1_000_000),
  name: z.string().max(255).optional(),
  allowList: z.string().max(ACCESS_LIST_MAX_LENGTH).optional(),
  denyList: z.string().max(ACCESS_LIST_MAX_LENGTH).optional(),
  expiresAt: z.string().max(64).optional(),
  password: z.string().max(256).optional(),
  allowDownload: z.boolean().optional(),
  emailProtected: z.boolean().optional(),
  emailAuthenticated: z.boolean().optional(),
  enableNotification: z.boolean().optional(),
  pauseWhenMuted: z.boolean().optional(),
  disablePlaybackSpeedChange: z.boolean().optional(),
  disableFastForward: z.boolean().optional(),
  viewerFolderUploadEnabled: z.boolean().optional(),
  viewerManagePermissions: z.array(z.enum(MANAGE_PERMS)).max(20).optional(),
  key: z.string().max(100).optional(),
});

const bulkLinksObjectSchema = z.object({
  organizationId: z.uuid(),
  /** Batch replay token; the action middleware dedupes the whole outcome. */
  idempotencyKey: z.string().max(255).optional(),
  documentId: z.uuid().optional(),
  dataRoomId: z.uuid().optional(),
  groupId: z.uuid().optional(),
  presetId: z.uuid().optional(),
  rows: z.array(rowInputSchema).min(1).max(MAX_BULK_LINK_ROWS),
  documentDownloadOnly: z.boolean().optional(),
  fileRequestMode: z.boolean().optional(),
  fileRequestNodeId: z.uuid().nullish(),
  fileRequestDataRoomId: z.uuid().nullish(),
  fileRequestDataRoomNodeId: z.uuid().nullish(),
});

// Module-level schema: source text (SWC macro retains `message`).
const sourceText = (d: MessageDescriptor): string => d.message ?? d.id;

export const bulkLinksSchema = bulkLinksObjectSchema.refine(
  (value) => !(value.documentId && value.dataRoomId),
  {
    error: sourceText(msg`Provide either documentId or dataRoomId, not both`),
    path: ["dataRoomId"],
  },
);
