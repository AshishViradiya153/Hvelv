import { z } from "zod";

import {
  dataroomIdSchema,
  documentIdSchema,
  folderIdSchema,
  organizationIdSchema,
} from "../../lib/ids.js";
import { booleanQuery, cursorQuerySchema } from "../pagination.js";

// Groups API contract: the OpenAPI registry, the v1 handlers and the
// dashboard fetchers all read these declarations.

/** Path params for /groups/{id}/members/{viewerId}. */
export const groupMemberPathSchema = z.object({
  id: z.string().min(1),
  viewerId: z.string().min(1),
});

export const groupSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  dataroomId: dataroomIdSchema.nullable(),
  allowForEveryone: z.boolean(),
  archivedAt: z.string().nullable(),
  memberCount: z.number().int(),
  linkCount: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/** Fat group repr: raw group columns + tag ids + related counts. */
export const groupDetailSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  dataRoomId: dataroomIdSchema.nullable(),
  organizationId: organizationIdSchema,
  allowForEveryone: z.boolean(),
  enableAllowList: z.boolean(),
  allowList: z.array(z.string()).nullable(),
  archivedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  rowVersion: z.number().int(),
  tagIds: z.array(z.string()),
  _count: z.object({
    memberships: z.number().int(),
    links: z.number().int(),
    permissions: z.number().int(),
  }),
});

/** Dashboard list row (`toGroupJson`): the groups table DTO. */
export const groupListRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  dataRoomId: dataroomIdSchema.nullable(),
  organizationId: organizationIdSchema,
  allowForEveryone: z.boolean(),
  enableAllowList: z.boolean(),
  allowList: z.array(z.string()),
  archivedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  _count: z.object({
    memberships: z.number().int(),
    links: z.number().int(),
  }),
  tagIds: z.array(z.string()).optional(),
});

export const groupListRowsPayloadSchema = z.object({
  data: z.array(groupListRowSchema),
  total: z.number().int(),
  page: z.number().int().optional(),
  perPage: z.number().int().optional(),
});

export const groupMemberSchema = z.object({
  id: z.string(),
  email: z.string(),
  verified: z.boolean(),
  createdAt: z.string().describe("When the viewer was first seen."),
  addedAt: z.string().describe("When the viewer joined this group."),
});

export const createGroupBodySchema = z
  .object({
    name: z.string().trim().min(1).max(255).describe("Group display name."),
    description: z
      .string()
      .trim()
      .max(500)
      .nullable()
      .optional()
      .describe("Optional description."),
    dataroomId: z
      .string()
      .min(1)
      .max(100)
      .nullable()
      .optional()
      .describe("Owning dataroom, or null for org-level."),
    allowForEveryone: z
      .boolean()
      .optional()
      .describe("Allow everyone in the room."),
  })
  .strict();

export const updateGroupBodySchema = z
  .object({
    name: z.string().trim().min(1).max(255).optional(),
    description: z.string().trim().max(500).nullable().optional(),
    allowForEveryone: z.boolean().optional(),
    allowList: z.array(z.string().trim().min(1).max(255)).max(500).optional(),
    isArchived: z.boolean().optional(),
  })
  .strict();

export const groupsDeleteQuerySchema = z
  .object({
    permanent: z
      .enum(["true", "false"])
      .optional()
      .default("false")
      .transform((value) => value === "true"),
  })
  .strict();

export const groupsListQuerySchema = cursorQuerySchema
  .extend({
    dataroomId: z
      .string()
      .min(1)
      .max(100)
      .optional()
      .describe("Filter to a dataroom."),
    isArchived: booleanQuery.describe("List archived groups instead."),
  })
  .strict();

export const groupMembersQuerySchema = cursorQuerySchema.strict();

export const addGroupMemberBodySchema = z
  .object({
    viewerId: z
      .string()
      .min(1)
      .max(100)
      .optional()
      .describe("Viewer id to add."),
    email: z
      .string()
      .trim()
      .check(z.email())
      .max(320)
      .optional()
      .describe("Viewer email to add."),
  })
  .strict()
  .refine((v) => Boolean(v.viewerId || v.email), {
    error: "viewerId or email is required",
  })
  .refine((v) => !(v.viewerId && v.email), {
    error: "Provide viewerId or email, not both",
  });

/** One row of the folder/document permission grid (groups and links). */
export const permissionGridEntrySchema = z.object({
  id: z.string(),
  name: z.string(),
  parentId: z.string().nullable(),
  canView: z.boolean(),
  canDownload: z.boolean(),
  hasPermission: z.boolean(),
});

export const permissionGridDocumentSchema = permissionGridEntrySchema.extend({
  /** Room folders containing this document; the tree lists it once. */
  locationCount: z.number().int(),
});

export const groupPermissionsPayloadSchema = z.object({
  folders: z.array(permissionGridEntrySchema),
  documents: z.array(permissionGridDocumentSchema),
});

export const updateGroupPermissionsBodySchema = z.strictObject({
  permissions: z
    .array(
      z.strictObject({
        documentId: documentIdSchema.optional(),
        folderId: folderIdSchema.optional(),
        canView: z.boolean(),
        canDownload: z.boolean(),
      }),
    )
    .max(1000),
});

export const groupPermissionsUpdatePayloadSchema = z.object({
  updated: z.number().int(),
});

export type Group = z.infer<typeof groupSchema>;
export type GroupDetail = z.infer<typeof groupDetailSchema>;
export type GroupListRow = z.infer<typeof groupListRowSchema>;
export type GroupMember = z.infer<typeof groupMemberSchema>;
export type PermissionGridEntry = z.infer<typeof permissionGridEntrySchema>;
export type PermissionGridDocument = z.infer<
  typeof permissionGridDocumentSchema
>;
export type GroupPermissionsPayload = z.infer<
  typeof groupPermissionsPayloadSchema
>;
