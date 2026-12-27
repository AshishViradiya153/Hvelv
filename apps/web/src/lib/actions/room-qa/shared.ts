import { z } from "zod";

import {
  dataroomIdSchema,
  linkIdSchema,
  organizationIdSchema,
} from "@hvelv/shared/lib/ids";

export const createQAWithAnswerSchema = z
  .object({
    question: z
      .string()
      .trim()
      .max(2000, "Question cannot exceed 2000 characters"),
    answer: z
      .string()
      .trim()
      .max(10000, "Answer cannot exceed 10000 characters"),
    dataRoomId: dataroomIdSchema,
    organizationId: organizationIdSchema,
    action: z.enum(["draft", "save", "save_and_publish"]),
    nodeId: z.uuid().optional(),
    documentId: z.uuid().optional(),
  })
  .refine(
    (data) =>
      data.action !== "draft" ||
      data.question.length > 0 ||
      data.answer.length > 0,
    { error: "Provide a question or answer", path: ["question"] },
  )
  .refine((data) => data.action === "draft" || data.question.length > 0, {
    error: "Question is required",
    path: ["question"],
  })
  .refine((data) => data.action === "draft" || data.answer.length > 0, {
    error: "Answer is required",
    path: ["answer"],
  });

export interface QAWithAnswerOptions {
  question: string;
  answer: string;
  dataRoomId: string;
  organizationId: string;
  action: "draft" | "save" | "save_and_publish";
  /** Per-intent key; the action middleware replays instead of duplicating. */
  idempotencyKey?: string | undefined;
  nodeId?: string | undefined;
  documentId?: string | undefined;
}

export interface AnswerUpdateOptions {
  answerId: string;
  answer?: string | undefined;
  status?: "DRAFT" | "PUBLISHED" | undefined;
  publish?: boolean | undefined;
  questionId: string;
  dataRoomId: string;
  organizationId: string;
}

export interface AnswerDeleteOptions {
  answerId: string;
  questionId: string;
  dataRoomId: string;
  organizationId: string;
}

export const createViewerQuestionSchema = z.object({
  question: z
    .string()
    .trim()
    .min(1, "Question is required")
    .max(2000, "Question cannot exceed 2000 characters"),
  dataRoomId: dataroomIdSchema,
  viewerId: z.string().min(1, "Viewer ID is required"),
  organizationId: organizationIdSchema,
  linkId: linkIdSchema,
  idempotencyKey: z.string().max(128).optional(),
  // Optional room context for per-document/folder Q&A filters.
  nodeId: z.uuid().optional(),
  documentId: z.uuid().optional(),
});

export interface ViewerQuestionCreateOptions {
  question: string;
  dataRoomId: string;
  viewerId: string;
  organizationId: string;
  linkId: string;
  /** Per-submit-intent key; retries after a lost response replay instead
   * of inserting a duplicate question (and re-emailing the team). */
  idempotencyKey?: string | undefined;
  nodeId?: string | undefined;
  documentId?: string | undefined;
}

/** Bound to the httpOnly dataroom session cookie - client IDs alone are not enough. */
