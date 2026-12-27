import { z } from "zod";

// Tags API contract: the OpenAPI registry, the tags handlers and the local-first
// catalog parser all read these declarations.

export const tagListItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  _count: z.object({ links: z.number().int() }),
});

/** `toTag` in handlers/tags: the single-tag DTO (create/get/update). */
export const tagSchema = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string().nullable(),
  organizationId: z.string(),
  createdAt: z.string(),
});

export const tagDeletedSchema = z.object({
  id: z.string(),
  deleted: z.literal(true),
});

export const tagsListPayloadSchema = z.object({
  tags: z.array(tagListItemSchema),
  total: z.number().int(),
  etag: z.string(),
});

/** Catalog rows live in IndexedDB and may hold ISO strings or revived Dates. */
export const tagListRowSchema = tagListItemSchema.extend({
  createdAt: z.union([z.string(), z.coerce.date()]),
  updatedAt: z.union([z.string(), z.coerce.date()]),
});

/** What the catalog parser reads from `GET /tags` (`etag` rides in headers/meta). */
export const tagsCatalogPayloadSchema = z.object({
  tags: z.array(tagListRowSchema),
  total: z.number().int().nonnegative(),
});

export type TagListItem = z.infer<typeof tagListItemSchema>;
export type TagListRow = z.infer<typeof tagListRowSchema>;
export type TagsListPayload = z.infer<typeof tagsListPayloadSchema>;
export type TagsCatalogPayload = z.infer<typeof tagsCatalogPayloadSchema>;
