import { z } from "zod";

import { dataroomIdSchema } from "../../lib/ids.js";
import { extendCursorQuery } from "../pagination.js";
import {
  folderNameFieldSchema,
  updateFolderSchema,
} from "./v1-writes.schema.js";

// Folders and node-mutation API contract: the OpenAPI registry, the v1
// handlers and the folder-tree clients all read these declarations.

export const spaceQueryField = z
  .enum(["personal", "library"])
  .optional()
  .describe("`personal` scopes to the calling user's personal space.");

export const spaceQuerySchema = z.object({ space: spaceQueryField });

export const folderSchema = z.object({
  id: z.string(),
  name: z.string(),
  parentId: z.string().nullable(),
  dataroomId: dataroomIdSchema.nullable(),
  space: z.enum(["LIBRARY", "PERSONAL", "DATAROOM"]),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const createFolderBodySchema = z
  .object({
    name: folderNameFieldSchema.describe("Folder name."),
    parentId: z
      .string()
      .min(1)
      .max(100)
      .nullable()
      .optional()
      .describe("Parent folder id, or null for top-level."),
    dataroomId: z
      .string()
      .min(1)
      .max(100)
      .nullable()
      .optional()
      .describe("Create inside a dataroom. Omit or null for library."),
    beforeNodeId: z
      .string()
      .min(1)
      .max(100)
      .optional()
      .describe("Insert before this sibling node (dataroom folders)."),
    afterNodeId: z
      .string()
      .min(1)
      .max(100)
      .optional()
      .describe("Insert after this sibling node (dataroom folders)."),
    intoSectionId: z
      .string()
      .min(1)
      .max(100)
      .optional()
      .describe("Create inside this section (dataroom folders)."),
  })
  .strict();

export const updateFolderBodySchema = z
  .object({
    name: folderNameFieldSchema.optional(),
    parentId: z.string().min(1).max(100).nullable().optional(),
  })
  .strict();

export const foldersListQuerySchema = extendCursorQuery({
  dataroomId: z
    .string()
    .min(1)
    .max(100)
    .optional()
    .describe("List folders in a dataroom. Omit for library folders."),
  parentId: z
    .string()
    .min(1)
    .max(100)
    .optional()
    .describe("Filter to children of this folder. Use `root` for top-level."),
});

/** Shared rename/move fields for org + room PATCH bodies. Cc rejection:
 * control chars poison path-derived flows (exports, ZIPs, folder paths). */
export const nodePatchFields = {
  name: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .regex(/^[^\p{Cc}]+$/u, "Name cannot contain control characters")
    .optional(),
  parent_id: z.string().nullable().optional(),
  parentId: z.string().nullable().optional(),
  // Placement aliases accepted by document/folder endpoints; handlers
  // normalize via pickParentIdFromBody.
  folder_id: z.string().nullable().optional(),
  folderId: z.string().nullable().optional(),
};

export const patchNodeSchema = z
  .object({
    ...nodePatchFields,
    toSpace: z.enum(["library", "personal"]).optional(),
    targetSpace: z.enum(["library", "personal"]).optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.parent_id !== undefined ||
      data.parentId !== undefined ||
      data.folder_id !== undefined ||
      data.folderId !== undefined ||
      data.toSpace !== undefined ||
      data.targetSpace !== undefined,
    { error: "No fields to update" },
  );

/** PATCH /nodes/{id}: folder rows parse `updateFolderSchema` (library) or the
 * personal branch's name/placement checks; documents and sections parse
 * `patchNodeSchema`. The union is the documented reality of the branches. */
export const updateNodeBodySchema = z.union([
  patchNodeSchema,
  updateFolderSchema,
]);

export const folderDestroyResultSchema = z.object({
  id: z.string(),
  destroyed: z.literal(true),
});

export const treeFolderSchema = z.object({
  id: z.string(),
  name: z.string(),
  parentId: z.string().nullable(),
  position: z.string().nullable(),
  createdAt: z.string().optional(),
  hasChildren: z.boolean(),
  documentsCount: z.number().int(),
});

/** Cache rows may hold ISO strings or revived Dates. */
export const treeFolderRowSchema = treeFolderSchema.extend({
  createdAt: z.union([z.string(), z.coerce.date()]).optional(),
});

export type FolderTreeNode = {
  id: string;
  name: string;
  parentId: string | null;
  children?: FolderTreeNode[] | undefined;
};

export const folderTreeNodeSchema: z.ZodType<FolderTreeNode> = z.lazy(() =>
  z.object({
    id: z.string(),
    name: z.string(),
    parentId: z.string().nullable(),
    children: z.array(folderTreeNodeSchema).optional(),
  }),
);
// Name the recursive def so zod emits `$defs.FolderTreeNode` (not `__schema0`);
// `hoistInlineDefs` then moves it to components (see openapi/index.ts).
z.globalRegistry.add(folderTreeNodeSchema, { id: "FolderTreeNode" });

export const folderTreeRootSchema = z.object({
  folders: z.array(treeFolderSchema),
});

export const folderTreeNodeListSchema = z.array(folderTreeNodeSchema);

export const folderTreeChildrenSchema = z.object({
  folders: z.array(treeFolderSchema).optional(),
});

/** Root/children return `{ folders }`; `?all=1` returns the nested tree array. */
export const folderTreePayloadSchema = z.union([
  folderTreeRootSchema,
  folderTreeNodeListSchema,
]);

export const folderTreeQuerySchema = z.object({
  all: z
    .literal("1")
    .optional()
    .describe("Return the full nested tree instead of one level."),
  parentId: z
    .string()
    .optional()
    .describe("Parent folder for one level; `root` = top level."),
  space: spaceQueryField,
  activeFilter: z.enum(["organization", "deleted"]).optional(),
  tagId: z
    .string()
    .optional()
    .describe("Comma-separated tag ids (repeatable)."),
  excludeFolderIds: z
    .string()
    .optional()
    .describe("Comma-separated folder ids to exclude with their subtrees."),
});

export const nodeBreadcrumbsQuerySchema = z.object({
  folderId: z.string().optional(),
  filter: z.enum(["organization", "deleted"]).optional(),
  space: z.enum(["personal", "library"]).optional(),
});

const nodeBaseSchema = z.object({
  id: z.string(),
  name: z.string(),
  parent_id: z.string().nullable(),
  organization_id: z.string(),
});

const folderNodeSchema = nodeBaseSchema.extend({
  created_at: z.string(),
  updated_at: z.string(),
});

const contentNodeSchema = nodeBaseSchema.extend({
  node_type: z.string(),
  document_id: z.string().nullable().optional(),
});

export const nodeMutationPayloadSchema = z.union([
  folderNodeSchema,
  contentNodeSchema,
]);

export const nodeTrashPayloadSchema = z.object({
  id: z.string(),
  deleted: z.literal(true),
  trashedFolderIds: z.array(z.string()),
});

export const nodeBreadcrumbsPayloadSchema = z.object({
  folders: z.array(z.object({ id: z.string().nullable(), name: z.string() })),
});

export const nodeCountPayloadSchema = z.object({
  count: z.number().int(),
});

export type FolderDto = z.infer<typeof folderSchema>;
export type TreeFolder = z.infer<typeof treeFolderSchema>;
export type TreeFolderRow = z.infer<typeof treeFolderRowSchema>;
export type NodeMutationPayload = z.infer<typeof nodeMutationPayloadSchema>;
