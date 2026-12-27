import { z } from "zod";

import { nameField } from "@hvelv/shared/api/schemas/v1-writes";
import {
  documentIdSchema,
  linkIdSchema,
  organizationIdSchema,
} from "@hvelv/shared/lib/ids";

export const archiveLinkSchema = z.object({
  linkId: linkIdSchema,
  organizationId: organizationIdSchema,
  isArchived: z.boolean(),
});

export interface ArchiveLinkOptions {
  linkId: string;
  organizationId: string;
  isArchived: boolean;
}

export const toggleLinkActiveSchema = z.object({
  linkId: linkIdSchema,
  organizationId: organizationIdSchema,
  isActive: z.boolean(),
});

export interface ToggleLinkActiveOptions {
  linkId: string;
  organizationId: string;
  isActive: boolean;
}

export const renameLinkSchema = z.object({
  linkId: linkIdSchema,
  organizationId: organizationIdSchema,
  name: nameField({ trim: true }),
});

export interface RenameLinkOptions {
  linkId: string;
  organizationId: string;
  name: string;
}

export interface DuplicateLinkOptions {
  linkId: string;
  organizationId: string;
  // Consumed by the action middleware's idempotency layer, not the schema.
  idempotencyKey?: string | undefined;
}

export interface GeneratePreviewTokenOptions {
  linkId: string;
  organizationId: string;
}

export const retargetLinkDocumentSchema = z.object({
  linkId: linkIdSchema,
  organizationId: organizationIdSchema,
  documentId: documentIdSchema,
});

export interface RetargetLinkDocumentOptions {
  linkId: string;
  organizationId: string;
  documentId: string;
}
