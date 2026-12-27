import { z } from "zod";

import { cursorQuerySchema, offsetPageQueryFields } from "../pagination.js";

// Viewers API contract: the OpenAPI registry, the v1 handlers, the query
// services and the dashboard fetchers all read these declarations. Wire
// schemas describe the v1 JSON; row schemas revive dates for client caches.

/** Path params for the contact-scoped reads. */
export const contactPathSchema = z.object({ viewerId: z.string().min(1) });

/** v1 cursor-list DTO (`toViewer`). */
export const viewerSchema = z.object({
  id: z.string(),
  email: z.string(),
  verified: z.boolean(),
  invitedAt: z.string().nullable(),
  isInternal: z.boolean(),
  isArchived: z.boolean(),
  viewsCount: z.number().int(),
  uploadsCount: z.number().int(),
  lastActivity: z.string().nullable(),
  lastViewerName: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/** Single-viewer DTO (`toViewerDetail`). */
export const viewerDetailSchema = z.object({
  id: z.string(),
  email: z.string(),
  verified: z.boolean(),
  invitedAt: z.string().nullable(),
  isInternal: z.boolean(),
  isArchived: z.boolean(),
  viewsCount: z.number().int(),
  lastActivity: z.string().nullable(),
  lastViewerName: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/** PATCH /viewers/{id} payload. */
export const viewerMutationSchema = z.object({
  id: z.string(),
  email: z.string(),
  isArchived: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/** GET /contacts/{viewerId}/viewer: the raw contact record. */
export const contactDetailSchema = z.object({
  id: z.string(),
  email: z.string(),
  verified: z.boolean(),
  invitedAt: z.string().nullable(),
  isInternal: z.boolean(),
  isArchived: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
  lastViewerName: z.string().nullable(),
  lastActivity: z.string().nullable(),
  totalViews: z.number(),
});

export const createViewerBodySchema = z
  .object({
    email: z.email().transform((v) => v.trim().toLowerCase()),
    isInternal: z.boolean().optional(),
    tags: z.array(z.string()).optional(),
  })
  .strict();

export const updateViewerBodySchema = z
  .object({
    name: z.string().min(1).max(255).optional(),
    isArchived: z.boolean().optional(),
  })
  .strict()
  .refine((v) => v.name !== undefined || v.isArchived !== undefined, {
    error: "Provide name or isArchived",
  });

export const viewersListQuerySchema = cursorQuerySchema
  .extend({
    search: z
      .string()
      .trim()
      .max(320)
      .optional()
      .describe("Filter by email or viewer name."),
    dataroomId: z
      .string()
      .min(1)
      .max(100)
      .optional()
      .describe("Filter to viewers active in a dataroom."),
    order: z
      .enum(["asc", "desc"])
      .optional()
      .describe("Creation order; default `desc` (newest first)."),
  })
  .strict();

/** Dashboard list row (`Viewer` query DTO, dates as ISO strings). */
export const viewerListItemSchema = z.object({
  id: z.string(),
  email: z.string(),
  verified: z.boolean(),
  invitedAt: z.iso.datetime().nullable(),
  isInternal: z.boolean(),
  isArchived: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  _count: z.object({ views: z.number().int(), uploads: z.number().int() }),
  lastActivity: z.iso.datetime().nullable(),
  lastViewerName: z.string().nullable(),
  tagIds: z.array(z.string()),
});

export const viewerListPayloadSchema = z.object({
  viewers: z.array(viewerListItemSchema),
  total: z.number().int(),
  pageCount: z.number().int(),
  servedPage: z.number().int(),
  truncated: z.boolean().optional(),
});

/** Same row with dates revived for the dashboard cache. */
export const viewerListRowSchema = viewerListItemSchema.extend({
  invitedAt: z.coerce.date().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  lastActivity: z.coerce.date().nullable(),
});

export const viewerListRowPayloadSchema = viewerListPayloadSchema.extend({
  viewers: z.array(viewerListRowSchema),
});

export const collectUploadSchema = z.object({
  documentId: z.string(),
  name: z.string(),
  folderCrumbs: z.array(z.object({ id: z.string(), name: z.string() })),
  dataRoomId: z.string().nullable(),
  type: z.string().nullable(),
  contentType: z.string().nullable(),
  uploadedAt: z.string(),
  uploadedByEmail: z.string().nullable(),
});

export const viewerVisitItemSchema = z.object({
  id: z.string(),
  contentName: z.string(),
  contentId: z.string(),
  contentType: z.enum(["document", "dataroom", "collect"]),
  viewDurationTotal: z.number(),
  viewedAt: z.string(),
  downloadedAt: z.string().nullable(),
  viewCount: z.number().int(),
  uploadCount: z.number().int(),
  uploads: z.array(collectUploadSchema),
  documentType: z.string().nullable(),
  documentContentType: z.string().nullable(),
  documentPageCount: z.number().int().nullable(),
});

export const viewerVisitsQuerySchema = z.object({
  ...offsetPageQueryFields,
  sort: z.string().optional(),
  since: z.string().optional().describe("Viewed-at lower bound (ISO)."),
  until: z.string().optional().describe("Viewed-at upper bound (ISO)."),
  contentName: z.string().optional(),
  cursor: z
    .string()
    .optional()
    .describe(
      "`nextCursor` from the previous page; switches to keyset mode for the default sort order.",
    ),
});

export const viewerVisitsPayloadSchema = z.object({
  visits: z.array(viewerVisitItemSchema),
  total: z
    .number()
    .int()
    .optional()
    .describe("Matching rows; omitted on cursor pages read without a count."),
  pageCount: z
    .number()
    .int()
    .optional()
    .describe("Pages at the requested size; omitted with `total`."),
  durationsIncomplete: z.boolean().optional(),
  durationSortTruncated: z
    .boolean()
    .optional()
    .describe(
      "Duration sort was refused because the contact has more visits than can be ranked.",
    ),
  nextCursor: z
    .string()
    .optional()
    .describe("Keyset position for the next page (default order only)."),
});

export const collectUploadRowSchema = collectUploadSchema.extend({
  uploadedAt: z.coerce.date(),
});

export const viewerVisitItemRowSchema = viewerVisitItemSchema.extend({
  viewedAt: z.coerce.date(),
  downloadedAt: z.coerce.date().nullable(),
  uploads: z.array(collectUploadRowSchema),
});

export const viewerVisitsRowPayloadSchema = viewerVisitsPayloadSchema.extend({
  visits: z.array(viewerVisitItemRowSchema),
});

export const viewerInvitationItemSchema = z.object({
  id: z.string(),
  status: z.string(),
  sentAt: z.string().nullable(),
  lastResentAt: z.string().nullable(),
  firstViewedAt: z.string().nullable(),
  resendCount: z.number().int(),
  campaign: z.object({
    status: z.string(),
    linkTypeContext: z.string(),
    link: z.object({
      id: z.string(),
      name: z.string().nullable(),
      // serializeInvite always resolves a display name (campaign subject
      // is the non-null fallback).
      contentName: z.string(),
    }),
  }),
});

export const viewerInvitationsPayloadSchema = z.object({
  invitations: z.array(viewerInvitationItemSchema),
});

export type Viewer = z.infer<typeof viewerSchema>;
export type ViewerDetail = z.infer<typeof viewerDetailSchema>;
export type ViewerListItem = z.infer<typeof viewerListItemSchema>;
export type ViewerListRow = z.infer<typeof viewerListRowSchema>;
export type ViewerVisitItem = z.infer<typeof viewerVisitItemSchema>;
export type ViewerVisitItemRow = z.infer<typeof viewerVisitItemRowSchema>;
