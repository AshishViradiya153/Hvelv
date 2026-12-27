import { z } from "zod";

import type { DataRoomBoardItemStatus } from "@hvelv/db/enums";
import { dataroomIdSchema, documentIdSchema } from "@hvelv/shared/lib/ids";
import {
  COMMENT_BODY_MAX_LENGTH,
  getRichTextPlainLength,
  isRichTextEmpty,
} from "@hvelv/shared/lib/richText";

import {
  REQUEST_STATUSES,
  type RequestStatus,
} from "@/features/datarooms/schemas/requests";

export const BOARD_ITEM_STATUSES = [
  "OPEN",
  "IN_PROGRESS",
  "COMPLETE",
  "CANCELLED",
] as const satisfies readonly DataRoomBoardItemStatus[];

export const boardItemStatusSchema = z.enum(BOARD_ITEM_STATUSES);

export type BoardItemStatus = DataRoomBoardItemStatus;

const itemRequestStatusSchema = z.enum(REQUEST_STATUSES);
export type BoardItemRequestStatus = RequestStatus;

const organizationIdField = z.string().min(1, "Organization ID is required");

const dataroomBoardScopeSchema = z.object({
  dataRoomId: dataroomIdSchema,
  organizationId: organizationIdField,
});

const boardItemScopeSchema = dataroomBoardScopeSchema.extend({
  itemId: z.string(),
});

export const createBoardItemSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title is required")
    .max(500, "Title is too long"),
  description: z
    .string()
    .trim()
    .max(5000, "Description is too long")
    .optional()
    .transform((v) => (v === "" ? undefined : v)),
  status: boardItemStatusSchema.optional(),
  assigneeIds: z.array(z.string()).max(100).optional(),
  startAt: z.iso.datetime().optional().nullable(),
  dueAt: z.iso.datetime().optional().nullable(),
  sectionId: z.string().optional().nullable(),
  parentItemId: z.string().optional().nullable(),
  dataRoomId: dataroomIdSchema,
  organizationId: organizationIdField,
});

export const updateBoardItemSchema = z
  .object({
    itemId: z.string(),
    dataRoomId: dataroomIdSchema,
    organizationId: organizationIdField,
    title: z
      .string()
      .trim()
      .min(1, "Title is required")
      .max(500, "Title is too long")
      .optional(),
    description: z
      .string()
      .trim()
      .max(5000, "Description is too long")
      .optional()
      .nullable()
      .transform((v) => (v === "" ? null : v)),
    status: boardItemStatusSchema.optional(),
    assigneeIds: z.array(z.string()).max(100).optional(),
    startAt: z.iso.datetime().optional().nullable(),
    dueAt: z.iso.datetime().optional().nullable(),
    sectionId: z.string().optional().nullable(),
    // WAIVED via waive action (locks + supersede).
    requestStatus: itemRequestStatusSchema
      .extract(["CANCELLED", "REQUESTED"])
      .optional(),
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.description !== undefined ||
      data.status !== undefined ||
      data.assigneeIds !== undefined ||
      data.startAt !== undefined ||
      data.dueAt !== undefined ||
      data.sectionId !== undefined ||
      data.requestStatus !== undefined,
    { error: "No fields to update" },
  );

export const reviewBoardSubmissionSchema = z.object({
  submissionId: z.string().min(1),
  dataRoomId: dataroomIdSchema,
  organizationId: organizationIdField,
  decision: z.enum(["approve", "reject"]),
  reason: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .nullable()
    .transform((v) => (v === "" ? null : v)),
});

export const waiveBoardItemSchema = boardItemScopeSchema;

export const closeBoardRequestSchema = boardItemScopeSchema;

export const startBoardReviewSchema = boardItemScopeSchema;

export const boardItemActionTypeSchema = z.enum([
  "LINK",
  "FILE_DOWNLOAD",
  "FILE_UPLOAD",
]);

export type BoardItemActionType = z.infer<typeof boardItemActionTypeSchema>;

const linkUrlSchema = z
  .string()
  .trim()
  .min(1, "URL is required")
  .max(2048)
  .refine(
    (value) => {
      try {
        const normalized = /^https?:\/\//i.test(value)
          ? value
          : `https://${value}`;
        new URL(normalized);
        return true;
      } catch {
        return false;
      }
    },
    { error: "Enter a valid URL" },
  )
  .transform((value) =>
    /^https?:\/\//i.test(value) ? value : `https://${value}`,
  );

const linkActionFieldsSchema = z.object({
  type: z.literal("LINK"),
  linkName: z.string().trim().min(1, "Link name is required").max(120),
  linkUrl: linkUrlSchema,
});

const fileDownloadFieldsSchema = z.object({
  type: z.literal("FILE_DOWNLOAD"),
  documentId: documentIdSchema,
});

const uploadFieldsSchema = z.object({
  type: z.literal("FILE_UPLOAD"),
  uploadNodeId: z.string().min(1, "Upload folder is required"),
});

export const upsertTaskActionSchema = boardItemScopeSchema.and(
  z.discriminatedUnion("type", [
    linkActionFieldsSchema,
    fileDownloadFieldsSchema,
    uploadFieldsSchema,
  ]),
);

export const deleteBoardItemSchema = boardItemScopeSchema;

export const archiveBoardItemSchema = boardItemScopeSchema;

export const restoreBoardItemSchema = boardItemScopeSchema;

// Separate name so task actions can diverge from board-item deletes.
export const deleteTaskActionSchema = boardItemScopeSchema;

export const createBoardSectionSchema = dataroomBoardScopeSchema.extend({
  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(120, "Name is too long"),
  description: z
    .string()
    .trim()
    .max(500, "Description is too long")
    .optional()
    .nullable()
    .transform((v) => (v === "" ? null : v)),
});

export const updateBoardSectionSchema = dataroomBoardScopeSchema
  .extend({
    sectionId: z.string(),
    name: z
      .string()
      .trim()
      .min(1, "Name is required")
      .max(120, "Name is too long")
      .optional(),
    description: z
      .string()
      .trim()
      .max(500, "Description is too long")
      .optional()
      .nullable()
      .transform((v) => (v === "" ? null : v)),
  })
  .refine((data) => data.name !== undefined || data.description !== undefined, {
    error: "No fields to update",
  });

export const deleteBoardSectionSchema = dataroomBoardScopeSchema.extend({
  sectionId: z.string(),
});

export const duplicateBoardItemSchema = boardItemScopeSchema;

export const getBoardItemSchema = boardItemScopeSchema;

// Relative reorder in ASC space; parentItemId set means subtask scope.
export const rebalanceBoardItemSchema = z
  .object({
    itemId: z.string(),
    overItemId: z.string(),
    placeBefore: z.boolean(),
    parentItemId: z.string().optional().nullable(),
    dataRoomId: dataroomIdSchema,
    organizationId: organizationIdField,
  })
  .refine((data) => data.itemId !== data.overItemId, {
    error: "Cannot reorder an item relative to itself",
  });

export const createCommentSchema = z.object({
  itemId: z.string(),
  dataRoomId: dataroomIdSchema,
  organizationId: organizationIdField,
  body: z
    .string()
    .refine((body) => !isRichTextEmpty(body), "Comment is required")
    .refine(
      (body) => getRichTextPlainLength(body) <= COMMENT_BODY_MAX_LENGTH,
      "Comment is too long",
    ),
});

export const updateCommentSchema = z.object({
  commentId: z.string(),
  dataRoomId: dataroomIdSchema,
  organizationId: organizationIdField,
  body: z
    .string()
    .refine((body) => !isRichTextEmpty(body), "Comment is required")
    .refine(
      (body) => getRichTextPlainLength(body) <= COMMENT_BODY_MAX_LENGTH,
      "Comment is too long",
    ),
});

export const deleteCommentSchema = z.object({
  commentId: z.string(),
  dataRoomId: dataroomIdSchema,
  organizationId: organizationIdField,
});
