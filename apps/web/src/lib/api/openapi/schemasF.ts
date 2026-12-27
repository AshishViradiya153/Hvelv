import "server-only";

import { z } from "zod";

import {
  AnswerStatus,
  BoardItemRequestStatus,
  DataRoomBoardItemStatus,
  QuestionPriority,
  QuestionStatus,
} from "@hvelv/db/schema";

import { dataEnvelope } from "./schemasA";
import { offsetPageQueryFields } from "./schemasB";

export const questionStatusSchema = z.enum(QuestionStatus.enumValues);
export const questionPrioritySchema = z.enum(QuestionPriority.enumValues);

export const roomQuestionUserSchema = z
  .object({
    id: z.string(),
    name: z.string().nullable(),
    email: z.string(),
  })
  .nullable();

export const roomQuestionListItemSchema = z.object({
  id: z.string(),
  question: z.string(),
  status: questionStatusSchema,
  priority: questionPrioritySchema,
  isPublished: z.boolean(),
  createdAt: z.string(),
  viewer: z
    .object({
      id: z.string(),
      email: z.string(),
      verified: z.boolean().optional(),
    })
    .nullable(),
  user: roomQuestionUserSchema,
  assignedTo: roomQuestionUserSchema,
  _count: z.object({ answers: z.number().int() }),
  draftAnswer: z.object({ id: z.string(), answer: z.string() }).nullable(),
  publishedAnswer: z.object({ id: z.string(), answer: z.string() }).nullable(),
});

export const roomQuestionsResponseSchema = z.object({
  questions: z.array(roomQuestionListItemSchema),
  total: z.number().int(),
});

export const roomQuestionsQuerySchema = z.object({
  ...offsetPageQueryFields,
  status: z
    .array(questionStatusSchema)
    .optional()
    .describe("Repeatable status filter."),
  priority: z
    .array(questionPrioritySchema)
    .optional()
    .describe("Repeatable priority filter."),
  assignedToId: z
    .array(z.string())
    .optional()
    .describe("Repeatable assignee ids; `unassigned` matches no assignee."),
  isPublished: z
    .array(z.string())
    .optional()
    .describe("Repeatable `true`/`false`."),
  documentId: z
    .array(z.string())
    .optional()
    .describe("Repeatable document ids."),
  folderId: z.array(z.string()).optional().describe("Repeatable folder ids."),
  askedBy: z.string().optional(),
  askedViewerId: z.string().optional(),
  askedUserId: z.string().optional(),
  sort: z.string().optional(),
});

export const roomQuestionDetailSchema = z.object({
  id: z.string(),
  question: z.string(),
  status: questionStatusSchema,
  priority: questionPrioritySchema,
  isPublished: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
  answeredAt: z.string().nullable(),
  closedAt: z.string().nullable(),
  viewer: z.object({ id: z.string(), email: z.string() }).nullable(),
  user: roomQuestionUserSchema,
  assignedTo: roomQuestionUserSchema,
  document: z.object({ id: z.string(), name: z.string() }).nullable(),
  folder: z.object({ id: z.string(), name: z.string() }).nullable(),
  answers: z.array(
    z.object({
      id: z.string(),
      answer: z.string(),
      status: z.string(),
      createdAt: z.string(),
      publishedAt: z.string().nullable(),
      user: roomQuestionUserSchema,
    }),
  ),
});

export const questionAnswersResponseSchema = z.object({
  answers: z.array(
    z.object({
      id: z.string(),
      answer: z.string(),
      status: z.enum(AnswerStatus.enumValues),
      createdAt: z.string(),
      updatedAt: z.string(),
      publishedAt: z.string().nullable(),
      user: z.object({
        id: z.string(),
        name: z.string().nullable(),
        email: z.string(),
      }),
    }),
  ),
  total: z.number().int(),
});

export const boardItemStatusSchema = z.enum(DataRoomBoardItemStatus.enumValues);
export const requestStatusSchema = z.enum(BoardItemRequestStatus.enumValues);

export const boardItemActionSchema = z.union([
  z.object({
    type: z.literal("LINK"),
    linkName: z.string(),
    linkUrl: z.string(),
  }),
  z.object({
    type: z.literal("FILE_DOWNLOAD"),
    documentId: z.string(),
    documentName: z.string(),
  }),
  z.object({
    type: z.literal("FILE_UPLOAD"),
    uploadNodeId: z.string().nullable(),
    uploadFolderName: z.string(),
  }),
]);

export const roomTaskItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  status: boardItemStatusSchema,
  requestStatus: requestStatusSchema.nullable(),
  startAt: z.string().nullable(),
  dueAt: z.string().nullable(),
  orderIndex: z.string(),
  sectionId: z.string().nullable(),
  assignees: z.array(
    z.object({
      userId: z.string().nullable(),
      name: z.string().nullable(),
      email: z.string(),
      image: z.string().nullable(),
    }),
  ),
  commentCount: z.number().int(),
  action: boardItemActionSchema.nullable(),
});

export const roomTasksListResponseSchema = dataEnvelope(
  z.object({
    items: z.array(roomTaskItemSchema),
    total: z.number().int(),
    pageCount: z.number().int(),
    servedPage: z.number().int(),
  }),
);

export const roomTaskSummaryResponseSchema = dataEnvelope(
  z.object({
    boxCounts: z.object({
      open: z.number().int(),
      overdue: z.number().int(),
      complete: z.number().int(),
      cancelled: z.number().int(),
      archived: z.number().int(),
      all: z.number().int(),
    }),
    total: z.number().int(),
    sections: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        description: z.string().nullable(),
        orderIndex: z.number().int(),
        taskCount: z.number().int(),
      }),
    ),
    unSectionedTaskCount: z.number().int(),
    awaitingReview: z.number().int(),
    overdueRequests: z.number().int(),
  }),
);

/** `view=summary` returns the summary; `list=1` (required otherwise) the paged items. */
export const roomTasksResponseSchema = z.union([
  roomTaskSummaryResponseSchema,
  roomTasksListResponseSchema,
]);

export const roomTasksQuerySchema = z.object({
  ...offsetPageQueryFields,
  view: z
    .string()
    .optional()
    .describe("`summary` returns box counts and sections instead of items."),
  filter: z
    .enum(["open", "overdue", "complete", "cancelled", "archived", "all"])
    .optional(),
  attention: z.enum(["needs_review", "overdue_request"]).optional(),
  list: z
    .literal("1")
    .optional()
    .describe("Required for the item list when `view` is not `summary`."),
  unsectioned: z.literal("1").optional(),
  sectionId: z.string().optional(),
  sort: z.string().optional(),
  title: z.string().optional(),
  statuses: z.string().optional().describe("Comma-separated board statuses."),
  assignees: z.string().optional().describe("Comma-separated user ids."),
  startFrom: z.string().optional(),
  startTo: z.string().optional(),
  dueFrom: z.string().optional(),
  dueTo: z.string().optional(),
  actionTypes: z
    .string()
    .optional()
    .describe("Comma-separated `LINK`/`FILE_DOWNLOAD`/`FILE_UPLOAD`/`NONE`."),
  createdBy: z.string().optional().describe("Comma-separated user ids."),
});

export const taskCommentUserSchema = z
  .object({
    id: z.string(),
    name: z.string().nullable(),
    email: z.string(),
    image: z.string().nullable(),
  })
  .nullable();

export const taskCommentsResponseSchema = dataEnvelope(
  z.object({
    comments: z.array(
      z.object({
        id: z.string(),
        body: z.string(),
        createdAt: z.string(),
        updatedAt: z.string(),
        userId: z.string().nullable(),
        user: taskCommentUserSchema,
      }),
    ),
    nextCursor: z.string().nullable().optional(),
  }),
);

export const taskCommentsQuerySchema = z.object({
  itemId: z.string().min(1),
  limit: z.coerce.number().int().min(1).max(500).optional(),
  after: z
    .string()
    .min(1)
    .optional()
    .describe("`<createdAt ISO>|<uuid>` from the previous page."),
});

export const taskSubtasksResponseSchema = dataEnvelope(
  z.object({
    subtasks: z.array(
      z.object({
        id: z.string(),
        title: z.string(),
        status: boardItemStatusSchema,
        orderIndex: z.string(),
      }),
    ),
  }),
);

export const taskSubtasksQuerySchema = z.object({
  parentItemId: z.string().min(1),
  includeArchived: z.literal("1").optional(),
});
