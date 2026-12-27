import { z } from "zod";

import {
  createTagSchema as createTagApiSchema,
  MAX_TAGS_PER_ENTITY,
  tagColorField,
  tagNameField,
} from "@hvelv/shared/api/schemas/v1-writes";
import { dataroomIdSchema, organizationIdSchema } from "@hvelv/shared/lib/ids";
import { TAG_IMPORT_LIMITS } from "@hvelv/shared/lib/tagImportLimits";

import { ASSIGNABLE_TYPES } from "@/lib/constants/content";

export const deleteTagSchema = z.object({
  tagId: z.string().min(1, "Tag ID is required"),
  organizationId: organizationIdSchema,
});

export interface TagDeleteOptions {
  tagId: string;
  organizationId: string;
}

export const updateTagSchema = z.object({
  tagId: z.string().min(1, "Tag ID is required"),
  name: tagNameField.optional(),
  color: tagColorField.nullable().optional(),
  organizationId: organizationIdSchema,
});

export interface TagUpdateOptions {
  tagId: string;
  name: string;
  color?: string | null | undefined;
  organizationId: string;
}

const contentTypeSchema = z.enum(ASSIGNABLE_TYPES);

export const getContentTagsSchema = z.object({
  contentType: contentTypeSchema,
  id: z.string().min(1, "ID is required"),
  organizationId: organizationIdSchema,
  dataRoomId: dataroomIdSchema.optional(),
  nodeId: z.string().min(1).optional(),
});

export type DocumentTagPlacement = { id: string; dataRoomId: string | null };

export class InvalidTagSelectionError extends Error {}

export interface ContentTagsOptions {
  contentType: z.infer<typeof contentTypeSchema>;
  id: string;
  organizationId: string;
  dataRoomId?: string | undefined;
  nodeId?: string | undefined;
}

export const updateContentTagsSchema = z.object({
  contentType: contentTypeSchema,
  id: z.string().min(1, "ID is required"),
  tagIds: z
    .array(z.uuid())
    .max(MAX_TAGS_PER_ENTITY, "Too many tags")
    .default([]),
  organizationId: organizationIdSchema,
  dataRoomId: dataroomIdSchema.optional(),
  nodeId: z.string().min(1).optional(),
});

export interface ContentTagsUpdateOptions {
  contentType: z.infer<typeof contentTypeSchema>;
  id: string;
  tagIds: string[];
  organizationId: string;
  dataRoomId?: string | undefined;
  nodeId?: string | undefined;
}

export const createTagSchema = createTagApiSchema.extend({
  organizationId: organizationIdSchema,
});

export interface TagCreateOptions {
  name: string;
  color?: string | undefined;
  organizationId: string;
}

const importTagItemSchema = z.object({
  name: tagNameField,
  color: tagColorField.nullable().optional(),
});

export const importTagsSchema = z.object({
  organizationId: organizationIdSchema,
  tags: z
    .array(importTagItemSchema)
    .min(1, "At least one tag is required")
    .max(
      TAG_IMPORT_LIMITS.maxCount,
      `Maximum of ${TAG_IMPORT_LIMITS.maxCount} tags per import exceeded`,
    ),
  idempotencyKey: z.string().optional(),
});

export interface ImportedTagInput {
  name: string;
  color?: string | null | undefined;
}

export interface TagsImportOptions {
  organizationId: string;
  tags: ImportedTagInput[];
  idempotencyKey?: string | undefined;
}
