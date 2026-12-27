import { z } from "zod";

import { nameField } from "@hvelv/shared/api/schemas/v1-writes";
import { dataroomIdSchema, organizationIdSchema } from "@hvelv/shared/lib/ids";

export interface RoomFromFolderOptions {
  folderId: string;
  dataroomName: string;
  organizationId: string;
  space?: "library" | "personal" | undefined;
  idempotencyKey?: string | undefined;
}

export interface RoomUpdateOptions {
  dataRoomId: string;
  name?: string | undefined;
  description?: string | null | undefined;
  enableQA?: boolean | undefined;
  roomOnlyUploads?: boolean | undefined;
  purposeType?: string | null | undefined;
  customPurpose?: string | null | undefined;
  organizationId: string;
}

export interface RoomDeleteOptions {
  dataRoomId: string;
  organizationId: string;
}

export const archiveSchema = z.object({
  dataRoomId: dataroomIdSchema,
  organizationId: organizationIdSchema,
  isArchived: z.boolean(),
});

export interface ArchiveOptions {
  dataRoomId: string;
  organizationId: string;
  isArchived: boolean;
}

export interface RoomCreateOptions {
  name: string;
  organizationId: string;
  purposeType?: string | undefined;
  customPurpose?: string | null | undefined;
  // Consumed by the action middleware's idempotency layer, not the schema.
  idempotencyKey?: string | undefined;
}

export const createRoomSchema = z.object({
  name: nameField({ trim: true }),
  organizationId: organizationIdSchema,
  purposeType: z.string().max(100).optional(),
  customPurpose: z.string().max(255).nullable().optional(),
});
