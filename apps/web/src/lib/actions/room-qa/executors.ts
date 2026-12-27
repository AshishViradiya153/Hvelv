import type {
  ActionOutcome,
  OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import {
  notifyQuestionAnswered,
  notifyQuestionAssigned,
  notifyQuestionStatus,
} from "@/features/notifications/server/emitters/board/questions";
import { emit } from "@/features/notifications/server/emitters/run";
import {
  auditQuestionAnswered,
  auditQuestionUpdated,
} from "@/lib/audit/dataroomQaAudit";
import { defined } from "@/lib/defined";

import "server-only";

import { waitUntil } from "@vercel/functions";
import { z } from "zod";

import { db, eq, exists, sql } from "@hvelv/db";
import type { QuestionPriority, QuestionStatus } from "@hvelv/db/enums";
import { dataRoom, dataRoomAnswer, dataRoomQuestion } from "@hvelv/db/schema";
import { dataroomIdSchema, organizationIdSchema } from "@hvelv/shared/lib/ids";

import { featureAllowed } from "@/features/billing/server/assertPlanLimit";
import {
  actionRoomActor,
  dataroomWritableError,
} from "@/features/datarooms/server/rooms/orgAccess";
import { lockWritableRoomTx } from "@/features/datarooms/server/rooms/roomLocks";
import {
  buildQuestionUpdateFields,
  validateQuestionPublish,
} from "@/lib/actions/room-qa/questionPublish";
import { fromZodError } from "@/lib/api/errors";
import { decText, encText } from "@/lib/crypto/encrypt";
import { andAll } from "@/lib/db/sqlPredicates";
import { sendQuestionAnsweredEmail } from "@/lib/emails/sendQuestionAnswered";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";
import { buildQaAnsweredDispatch } from "@/lib/webhooks/emitOperations";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

const QUESTION_PRIORITIES = [
  "LOW",
  "NORMAL",
  "HIGH",
  "URGENT",
] as const satisfies readonly QuestionPriority[];

const QUESTION_STATUS_TRANSITIONS: Record<
  QuestionStatus,
  readonly QuestionStatus[]
> = {
  OPEN: ["IN_PROGRESS", "ANSWERED", "CLOSED"],
  IN_PROGRESS: ["OPEN", "ANSWERED", "CLOSED"],
  ANSWERED: ["OPEN", "IN_PROGRESS", "CLOSED"],
  CLOSED: ["OPEN", "IN_PROGRESS", "ANSWERED"],
};

export interface QuestionUpdateOptions extends Record<string, unknown> {
  questionId: string;
  question?: string | undefined;
  priority?: QuestionPriority | undefined;
  status?: QuestionStatus | undefined;
  assignedToId?: string | null | undefined;
  isPublished?: boolean | undefined;
  dataRoomId: string;
  organizationId: string;
}
/** Shared Q&A write gate: org room, not archived, plan allows Q&A. */
export async function qaRoomAccessError(
  context: OrgActionContext,
  dataRoomId: unknown,
): Promise<string | null> {
  if (typeof dataRoomId !== "string" || !dataRoomId.trim()) {
    return "Data room ID is required";
  }
  if (!(await featureAllowed(context.organization.id, "qa"))) {
    return "Q&A is not available on this plan";
  }
  return dataroomWritableError(
    dataRoomId.trim(),
    context.organization.id,
    actionRoomActor(context),
  );
}

export async function executeUpdateQuestion(
  context: OrgActionContext,
  params: QuestionUpdateOptions,
): Promise<
  ActionOutcome<{
    id: string;
  }>
> {
  const {
    questionId,
    question,
    priority,
    status,
    assignedToId,
    isPublished,
    dataRoomId,
  } = params;
  const finalOrganizationId = context.organization.id;
  const roomError = await qaRoomAccessError(context, dataRoomId);
  if (roomError) return { success: false, error: roomError };
  if (
    !questionId ||
    typeof questionId !== "string" ||
    questionId.trim().length === 0
  ) {
    return {
      success: false,
      error: "Question ID is required",
    };
  }
  const trimmedQuestionId = questionId.trim();
  const existingQuestion = await db.query.dataRoomQuestion.findFirst({
    columns: {
      id: true,
      status: true,
      question: true,
      assignedToId: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, trimmedQuestionId),
          eq(t.dataRoomId, dataRoomId),
          exists(
            sql`(select 1 from ${dataRoom} where ${dataRoom.id} = ${t.dataRoomId} and ${dataRoom.organizationId} = ${finalOrganizationId})`,
          ),
        ),
    },
    with: {
      dataRoom: {
        columns: { name: true },
      },
    },
  });
  if (!existingQuestion) {
    return {
      success: false,
      error: "Question not found or access denied",
    };
  }
  if (
    priority !== undefined ||
    status !== undefined ||
    assignedToId !== undefined
  ) {
    const publishedAnswer = await db.query.dataRoomAnswer.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.questionId, trimmedQuestionId),
            eq(t.status, "PUBLISHED" as const),
          ),
      },
    });
    if (publishedAnswer) {
      return {
        success: false,
        error: "A published answer locks status, priority and assignee",
      };
    }
  }
  const updateFields: {
    question?: string | undefined;
    priority?: QuestionPriority | undefined;
    status?: QuestionStatus | undefined;
    assignedToId?: string | null | undefined;
    isPublished?: boolean | undefined;
    publishedAt?: Date | null | undefined;
    publishedById?: string | null | undefined;
    closedAt?: Date | null | undefined;
    answeredAt?: Date | null | undefined;
    updatedAt?: Date | undefined;
  } = {};
  if (question !== undefined) {
    const trimmedQuestion = question.trim();
    if (!trimmedQuestion) {
      return {
        success: false,
        error: "Question cannot be empty",
      };
    }
    if (trimmedQuestion.length > 2000) {
      return {
        success: false,
        error: "Question cannot exceed 2000 characters",
      };
    }
    updateFields.question = encText(trimmedQuestion);
  }
  if (priority !== undefined) {
    if (!(QUESTION_PRIORITIES as readonly string[]).includes(priority)) {
      return {
        success: false,
        error: `Invalid priority. Must be one of: ${QUESTION_PRIORITIES.join(", ")}`,
      };
    }
    updateFields.priority = priority;
  }
  if (isPublished !== undefined) {
    if (isPublished) {
      const validationError = await validateQuestionPublish(
        trimmedQuestionId,
        existingQuestion.status,
      );
      if (validationError) {
        return {
          success: false,
          error: validationError.message,
          code: validationError.code,
        };
      }
    }
    updateFields.isPublished = isPublished;
    if (isPublished) {
      updateFields.publishedAt = new Date();
      updateFields.publishedById = context.user.id;
    } else {
      updateFields.publishedAt = null;
      updateFields.publishedById = null;
    }
  }
  if (status !== undefined) {
    const currentStatus = existingQuestion.status;
    const allowedNextStatuses = QUESTION_STATUS_TRANSITIONS[currentStatus];
    if (!allowedNextStatuses.includes(status)) {
      return {
        success: false,
        error: `Cannot transition from ${currentStatus} to ${status}. Valid transitions: ${allowedNextStatuses.join(", ")}`,
      };
    }
    updateFields.status = status;
    if (status === "ANSWERED" && existingQuestion.status !== "ANSWERED") {
      updateFields.answeredAt = new Date();
    }
    if (status === "CLOSED" && existingQuestion.status !== "CLOSED") {
      updateFields.closedAt = new Date();
    }
    if (status === "OPEN" && existingQuestion.status !== "OPEN") {
      updateFields.answeredAt = null;
      updateFields.closedAt = null;
    }
  }
  if (assignedToId !== undefined) {
    if (assignedToId) {
      if (
        typeof assignedToId !== "string" ||
        assignedToId.trim().length === 0
      ) {
        return {
          success: false,
          error: "Assigned user ID must be a non-empty string",
        };
      }
      const assignedUser = await db.query.Member.findFirst({
        where: {
          userId: assignedToId.trim(),
          organizationId: finalOrganizationId,
        },
      });
      if (!assignedUser) {
        return {
          success: false,
          error: "Assigned user not found in organization",
        };
      }
      updateFields.assignedToId = assignedToId.trim();
    } else {
      updateFields.assignedToId = null;
    }
  }
  if (Object.keys(updateFields).length === 0) {
    return {
      success: false,
      error: "No valid fields provided to update",
    };
  }
  updateFields.updatedAt = new Date();
  // Re-validate under the question row lock: the pre-read status and the
  // published-answer lock race concurrent updates/publishes.
  let updatedQuestion: { id: string } | undefined;
  try {
    updatedQuestion = await db.transaction(async (tx) => {
      await lockWritableRoomTx(tx, dataRoomId, finalOrganizationId);
      const [locked] = await tx
        .select({ status: dataRoomQuestion.status })
        .from(dataRoomQuestion)
        .where(eq(dataRoomQuestion.id, trimmedQuestionId))
        .for("update")
        .limit(1);
      if (!locked) return undefined;
      if (
        updateFields.status !== undefined &&
        locked.status !== existingQuestion.status
      ) {
        const allowed = QUESTION_STATUS_TRANSITIONS[locked.status];
        if (!allowed.includes(updateFields.status)) {
          throw new Error(
            `Cannot transition from ${locked.status} to ${updateFields.status}. Valid transitions: ${allowed.join(", ")}`,
          );
        }
      }
      if (
        priority !== undefined ||
        status !== undefined ||
        assignedToId !== undefined
      ) {
        const publishedAnswer = await tx.query.dataRoomAnswer.findFirst({
          columns: { id: true },
          where: {
            RAW: (t) =>
              andAll(
                eq(t.questionId, trimmedQuestionId),
                eq(t.status, "PUBLISHED" as const),
              ),
          },
        });
        if (publishedAnswer) {
          throw new Error(
            "A published answer locks status, priority and assignee",
          );
        }
      }
      // Re-validate publishability under lock: a concurrent unpublish of
      // the last published answer must not leave isPublished=true with none.
      if (isPublished === true) {
        const pub = await tx.query.dataRoomAnswer.findFirst({
          columns: { id: true },
          where: {
            RAW: (t) =>
              andAll(
                eq(t.questionId, trimmedQuestionId),
                eq(t.status, "PUBLISHED" as const),
              ),
          },
        });
        if (!pub) {
          throw new Error("Cannot publish question without a published answer");
        }
        if (
          locked.status !== "ANSWERED" &&
          updateFields.status !== "ANSWERED"
        ) {
          throw new Error(
            "Cannot publish question. Question status must be ANSWERED to publish",
          );
        }
      }
      const [row] = await tx
        .update(dataRoomQuestion)
        .set(updateFields)
        .where(eq(dataRoomQuestion.id, trimmedQuestionId))
        .returning({ id: dataRoomQuestion.id });
      return row;
    });
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Question not found or access denied",
    };
  }
  if (!updatedQuestion) {
    return {
      success: false,
      error: "Question not found or access denied",
    };
  }
  auditQuestionUpdated({
    organizationId: finalOrganizationId,
    dataRoomId,
    user: context.user,
    question: {
      id: trimmedQuestionId,
      text:
        question !== undefined
          ? question.trim()
          : decText(existingQuestion.question),
    },
    metadata: {
      fields: [
        "question",
        "priority",
        "status",
        "assignedToId",
        "isPublished",
      ].filter((field) => field in updateFields),
      ...(updateFields.status !== undefined
        ? {
            status: {
              previous: existingQuestion.status,
              current: updateFields.status,
            },
          }
        : {}),
      ...(updateFields.isPublished !== undefined
        ? { isPublished: updateFields.isPublished }
        : {}),
    },
  });
  if (
    updateFields.assignedToId &&
    updateFields.assignedToId !== existingQuestion.assignedToId
  ) {
    const assigneeId = updateFields.assignedToId;
    waitUntil(
      emit("question:assigned", () =>
        notifyQuestionAssigned(trimmedQuestionId, assigneeId, context.user.id),
      ),
    );
  }
  if (
    updateFields.status !== undefined &&
    updateFields.status !== existingQuestion.status
  ) {
    waitUntil(
      emit("question:status", () =>
        notifyQuestionStatus(
          trimmedQuestionId,
          defined(updateFields.status),
          context.user.id,
        ),
      ),
    );
  }
  return {
    success: true,
    data: { id: updatedQuestion.id },
  };
}
const createAnswerSchema = z
  .object({
    answer: z
      .string()
      .trim()
      .max(10000, "Answer cannot exceed 10000 characters"),
    questionId: z.string().min(1, "Question ID is required"),
    dataRoomId: dataroomIdSchema,
    organizationId: organizationIdSchema,
    action: z
      .enum(["draft", "save", "save_and_publish"])
      .optional()
      .default("draft"),
  })
  .refine((data) => data.action === "draft" || data.answer.trim().length > 0, {
    error: "Answer is required",
    path: ["answer"],
  });
export interface AnswerCreateOptions extends Record<string, unknown> {
  answer: string;
  questionId: string;
  dataRoomId: string;
  organizationId: string;
  action?: "draft" | "save" | "save_and_publish" | undefined;
}
export async function executeCreateAnswer(
  context: OrgActionContext,
  params: AnswerCreateOptions,
): Promise<
  ActionOutcome<{
    id: string;
    answer: string;
  }>
> {
  const {
    answer: rawAnswer,
    questionId: rawQuestionId,
    dataRoomId: rawDataRoomId,
    organizationId: rawOrganizationId,
    action: rawAction,
  } = params;
  const validationResult = createAnswerSchema.safeParse({
    answer: rawAnswer,
    questionId: rawQuestionId,
    dataRoomId: rawDataRoomId,
    organizationId: rawOrganizationId,
    action: rawAction || "draft",
  });
  if (!validationResult.success) {
    const zodErrorResponse = fromZodError(validationResult.error);
    return {
      success: false,
      error: zodErrorResponse.error.message,
    };
  }
  const validated = validationResult.data;
  const {
    answer: validatedAnswer,
    questionId: validatedQuestionId,
    action: validatedAction,
  } = validated;
  const finalOrganizationId = context.organization.id;
  const roomError = await qaRoomAccessError(context, rawDataRoomId);
  if (roomError) return { success: false, error: roomError };
  const question = await db.query.dataRoomQuestion.findFirst({
    columns: {
      id: true,
      question: true,
      status: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, validatedQuestionId),
          eq(t.dataRoomId, validated.dataRoomId),
          exists(
            sql`(select 1 from ${dataRoom} where ${dataRoom.id} = ${t.dataRoomId} and ${dataRoom.organizationId} = ${finalOrganizationId})`,
          ),
        ),
    },
    with: {
      dataRoom: {
        columns: {
          id: true,
          name: true,
        },
      },
    },
  });
  if (!question) {
    return {
      success: false,
      error: "Question not found or access denied",
    };
  }
  if (question.status === "CLOSED") {
    return {
      success: false,
      error: "Cannot create answer for a closed question",
    };
  }
  const isPublish = validatedAction === "save_and_publish";
  const answerStatus = validatedAction === "draft" ? "DRAFT" : "PUBLISHED";
  const questionStatus =
    validatedAction === "draft" ? "IN_PROGRESS" : "ANSWERED";
  let createdAnswer;
  let answerDispatch: Dispatch | null;
  try {
    const created = await db.transaction(async (tx) => {
      await lockWritableRoomTx(tx, validated.dataRoomId, finalOrganizationId);
      // Lock the question first: the CLOSED check and status derivation
      // below must not race a concurrent close/status update.
      const [lockedQuestion] = await tx
        .select({ status: dataRoomQuestion.status })
        .from(dataRoomQuestion)
        .where(eq(dataRoomQuestion.id, validatedQuestionId))
        .for("update")
        .limit(1);
      if (!lockedQuestion || lockedQuestion.status === "CLOSED") {
        throw new Error("Cannot create answer for a closed question");
      }
      const [answerRow] = await tx
        .insert(dataRoomAnswer)
        .values({
          answer: encText(validatedAnswer || ""),
          questionId: validatedQuestionId,
          userId: context.user.id,
          status: answerStatus,
          publishedAt: isPublish ? new Date() : null,
        })
        .returning();
      if (!answerRow) {
        throw new Error("Failed to create answer");
      }
      const questionUpdateFields = buildQuestionUpdateFields({
        currentQuestionStatus: lockedQuestion.status,
        newQuestionStatus: questionStatus,
        answerStatus,
        publish: isPublish,
        userId: context.user.id,
      });
      if (Object.keys(questionUpdateFields).length > 0) {
        await tx
          .update(dataRoomQuestion)
          .set({ ...questionUpdateFields, updatedAt: new Date() })
          .where(eq(dataRoomQuestion.id, validatedQuestionId));
      }
      const dispatch =
        answerStatus === "PUBLISHED"
          ? await buildQaAnsweredDispatch(tx, {
              organizationId: finalOrganizationId,
              userId: context.user.id,
              dataroom: {
                id: question.dataRoom.id,
                name: question.dataRoom.name,
              },
              question: { id: question.id, text: decText(question.question) },
              answer: { id: answerRow.id, text: validatedAnswer },
              answeredBy: {
                id: context.user.id,
                email: context.user.email,
                name: context.user.name,
              },
            })
          : null;
      return { answer: answerRow, dispatch };
    });
    createdAnswer = created.answer;
    answerDispatch = created.dispatch;
  } catch (error) {
    console.error("Error in createAnswer:", error);
    return {
      success: false,
      error: "Failed to create answer. Please try again.",
    };
  }
  if (validatedAction !== "draft") {
    waitUntil(
      sendQuestionAnsweredEmail({
        questionId: validatedQuestionId,
        answer: validatedAnswer,
      }).catch((error: unknown) => {
        console.error("Failed to send question answered notification:", error);
      }),
    );
    waitUntil(
      emit("question:answered", () =>
        notifyQuestionAnswered(
          validatedQuestionId,
          createdAnswer.id,
          validatedAnswer,
        ),
      ),
    );
  }
  if (answerDispatch) {
    enqueueWebhooks(finalOrganizationId, answerDispatch);
  }
  auditQuestionAnswered({
    organizationId: finalOrganizationId,
    dataRoomId: validated.dataRoomId,
    user: context.user,
    question: { id: question.id, text: decText(question.question) },
    metadata: { answerStatus },
  });
  return {
    success: true,
    data: {
      id: createdAnswer.id,
      answer: validatedAnswer,
    },
  };
}
