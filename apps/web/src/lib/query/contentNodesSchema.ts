import { z } from "zod";

/** Wire schemas for content-node pages, shared by the content table,
 * fetch-all-pages helper, and the library document picker. */

const ownerSchema = z
  .object({
    id: z.string(),
    name: z.string().nullable(),
    email: z.string(),
    image: z.string().nullable(),
  })
  .nullable();

const uploadedByViewerSchema = z
  .object({ id: z.string(), email: z.string() })
  .nullable();

const sourceLinkSchema = z
  .object({
    id: z.string(),
    name: z.string().nullable(),
    linkType: z.string(),
  })
  .nullable();

const baseFields = {
  nodeId: z.string(),
  name: z.string(),
  parentId: z.string().nullable(),
  position: z.string(),
  indexNumber: z.number().nullable(),
  owner: ownerSchema,
  uploadedByViewer: uploadedByViewerSchema,
  tagIds: z.array(z.string()),
};

const subtreeCountsSchema = z.object({
  documents: z.number(),
  folders: z.number(),
});

const documentFields = {
  documentId: z.string(),
  type: z.string().nullable(),
  contentType: z.string().nullable(),
  pageCount: z.number().nullable(),
  convertedPdfPath: z.string().nullable(),
  isAgreement: z.boolean(),
  libraryVisible: z.boolean(),
  downloadOnly: z.boolean(),
  linkCount: z.number(),
  viewCount: z.number(),
  sourceLink: sourceLinkSchema,
  datarooms: z.array(z.object({ id: z.string(), name: z.string() })),
};

/** Dates revived to `Date` (matches the server `ContentNodeRow` type). */
export const contentNodesPageSchema = z.object({
  items: z.array(
    z.discriminatedUnion("kind", [
      z.object({
        kind: z.literal("folder"),
        ...baseFields,
        createdAt: z.coerce.date(),
        deletedAt: z.coerce.date().nullable(),
        subtreeCounts: subtreeCountsSchema,
      }),
      z.object({
        kind: z.literal("document"),
        ...baseFields,
        ...documentFields,
        createdAt: z.coerce.date(),
        deletedAt: z.coerce.date().nullable(),
      }),
      z.object({
        kind: z.literal("section"),
        ...baseFields,
        createdAt: z.coerce.date(),
        deletedAt: z.coerce.date().nullable(),
      }),
    ]),
  ),
  total: z.number(),
  pageCount: z.number(),
  servedPage: z.number(),
  reachableTotal: z.number().optional(),
});

/** Dates stay ISO strings (the `useContentNodes` hook revives them itself). */
export const wireContentNodesPageSchema = z.object({
  items: z.array(
    z.discriminatedUnion("kind", [
      z.object({
        kind: z.literal("folder"),
        ...baseFields,
        createdAt: z.string(),
        deletedAt: z.string().nullable(),
        subtreeCounts: subtreeCountsSchema,
      }),
      z.object({
        kind: z.literal("document"),
        ...baseFields,
        ...documentFields,
        createdAt: z.string(),
        deletedAt: z.string().nullable(),
      }),
      z.object({
        kind: z.literal("section"),
        ...baseFields,
        createdAt: z.string(),
        deletedAt: z.string().nullable(),
      }),
    ]),
  ),
  total: z.number(),
  pageCount: z.number(),
  servedPage: z.number(),
  reachableTotal: z.number().optional(),
});

export const wireContentNodesPageResponseSchema = z
  .object({ data: wireContentNodesPageSchema })
  .transform((v) => v.data);

export const contentNodesPageResponseSchema = z
  .object({ data: contentNodesPageSchema })
  .transform((v) => v.data);
