import "server-only";

import { waitUntil } from "@vercel/functions";

import { and, count, db, eq, exists, ne, sql } from "@hvelv/db";
import { dataRoom, dataRoomAnswer, dataRoomQuestion } from "@hvelv/db/schema";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { lockWritableRoomTx } from "@/features/datarooms/server/rooms/roomLocks";
import { notifyQuestionAnswered } from "@/features/notifications/server/emitters/board/questions";
import { emit } from "@/features/notifications/server/emitters/run";
import {
  executeCreateAnswer,
  executeUpdateQuestion,
  qaRoomAccessError,
  type AnswerCreateOptions,
  type QuestionUpdateOptions,
} from "@/lib/actions/room-qa/executors";
import { ApiError, fromZodError } from "@/lib/api/errors";
import {
  auditAnswerDeleted,
  auditAnswerUpdated,
  auditQuestionAnswered,
  auditQuestionAsked,
} from "@/lib/audit/dataroomQaAudit";
import { decText, encText } from "@/lib/crypto/encrypt";
import { andAll } from "@/lib/db/sqlPredicates";
import { sendQuestionAnsweredEmail } from "@/lib/emails/sendQuestionAnswered";
import { buildQaAnsweredDispatch } from "@/lib/webhooks/emitOperations";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

import {
  createQAWithAnswerSchema,
  type AnswerDeleteOptions,
  type AnswerUpdateOptions,
  type QAWithAnswerOptions,
} from "./shared";

export const updateQuestion = withActionAuthAndOrg<
  QuestionUpdateOptions,
  { id: string }
>(executeUpdateQuestion, { minRole: "member" });

export const createQAWithAnswer = withActionAuthAndOrg<
  QAWithAnswerOptions,
  { questionId: string; answerId: string }
>(
  async (
    context: OrgActionContext,
    params: QAWithAnswerOptions,
  ): Promise<ActionOutcome<{ questionId: string; answerId: string }>> => {
    const {
      question: rawQuestion,
      answer: rawAnswer,
      dataRoomId: rawDataRoomId,
      organizationId: rawOrganizationId,
      action: rawAction,
    } = params;

    const validationResult = createQAWithAnswerSchema.safeParse({
      question: rawQuestion,
      answer: rawAnswer,
      dataRoomId: rawDataRoomId,
      organizationId: rawOrganizationId,
      action: rawAction,
      nodeId: params.nodeId,
      documentId: params.documentId,
    });

    if (!validationResult.success) {
      const zodErrorResponse = fromZodError(validationResult.error);
      return {
        success: false,
        error: zodErrorResponse.error.message,
      };
    }

    const validated = validationResult.data;
    const { question, answer, dataRoomId, action, nodeId, documentId } =
      validated;

    const finalOrganizationId = context.organization.id;

    const dataroom = await db.query.dataRoom.findFirst({
      columns: { id: true, name: true },
      where: { id: dataRoomId, organizationId: finalOrganizationId },
    });

    if (!dataroom) {
      return {
        success: false,
        error: "Data room not found",
      };
    }

    const writableError = await qaRoomAccessError(context, dataRoomId);
    if (writableError) {
      return {
        success: false,
        error: writableError,
      };
    }

    const isPublish = action === "save_and_publish";
    const questionStatus = action === "draft" ? "IN_PROGRESS" : "ANSWERED";
    const answerStatus = action === "draft" ? "DRAFT" : "PUBLISHED";

    // Validate optional room context up front (typed outcome, no throw).
    let staffNodeId: string | null = null;
    let staffDocumentId: string | null = null;
    if (nodeId) {
      const node = await db.query.node.findFirst({
        columns: { id: true, documentId: true },
        where: {
          id: nodeId,
          dataRoomId,
          organizationId: finalOrganizationId,
          status: "active",
        },
      });
      if (!node) {
        return {
          success: false,
          error: "Selected item was not found in this data room",
        };
      }
      if (documentId && documentId !== node.documentId) {
        return {
          success: false,
          error: "Selected document does not match the selected item",
        };
      }
      staffNodeId = node.id;
      staffDocumentId = node.documentId ?? null;
    } else if (documentId) {
      const node = await db.query.node.findFirst({
        columns: { id: true },
        where: {
          documentId,
          dataRoomId,
          organizationId: finalOrganizationId,
          nodeType: "DOCUMENT",
          status: "active",
        },
      });
      if (!node) {
        return {
          success: false,
          error: "Selected document was not found in this data room",
        };
      }
      staffNodeId = null;
      staffDocumentId = documentId;
    }

    const result = await db.transaction(async (tx) => {
      await lockWritableRoomTx(tx, dataRoomId, finalOrganizationId);
      const [createdQuestion] = await tx
        .insert(dataRoomQuestion)
        .values({
          question: encText(question),
          dataRoomId,
          nodeId: staffNodeId,
          documentId: staffDocumentId,
          userId: context.user.id,
          status: questionStatus,
          priority: "NORMAL",
          isPublished: isPublish,
          publishedAt: isPublish ? new Date() : null,
          publishedById: isPublish ? context.user.id : null,
          answeredAt: questionStatus === "ANSWERED" ? new Date() : null,
        })
        .returning({ id: dataRoomQuestion.id });

      if (!createdQuestion) {
        throw new Error("Failed to create question");
      }

      const [createdAnswer] = await tx
        .insert(dataRoomAnswer)
        .values({
          answer: encText(answer),
          questionId: createdQuestion.id,
          userId: context.user.id,
          status: answerStatus,
          publishedAt: isPublish ? new Date() : null,
        })
        .returning({ id: dataRoomAnswer.id });

      if (!createdAnswer) {
        throw new Error("Failed to create answer");
      }

      return {
        questionId: createdQuestion.id,
        answerId: createdAnswer.id,
        questionText: question,
      };
    });

    auditQuestionAsked({
      organizationId: finalOrganizationId,
      dataRoomId,
      question: { id: result.questionId, text: result.questionText },
      actor: { type: "USER", user: context.user },
    });

    auditQuestionAnswered({
      organizationId: finalOrganizationId,
      dataRoomId,
      user: context.user,
      question: { id: result.questionId, text: result.questionText },
      metadata: { answerStatus },
    });

    return {
      success: true,
      data: {
        questionId: result.questionId,
        answerId: result.answerId,
      },
    };
  },
  { minRole: "member" },
);

export const createAnswer = withActionAuthAndOrg<
  AnswerCreateOptions,
  { id: string; answer: string }
>(executeCreateAnswer, { minRole: "member" });

export const updateAnswer = withActionAuthAndOrg<
  AnswerUpdateOptions,
  { id: string }
>(
  async (
    context: OrgActionContext,
    params: AnswerUpdateOptions,
  ): Promise<ActionOutcome<{ id: string }>> => {
    const { answerId, answer, status, questionId, dataRoomId } = params;

    const finalOrganizationId = context.organization.id;
    const roomError = await qaRoomAccessError(context, dataRoomId);
    if (roomError) return { success: false, error: roomError };

    if (
      !answerId ||
      typeof answerId !== "string" ||
      answerId.trim().length === 0
    ) {
      return {
        success: false,
        error: "Answer ID is required",
      };
    }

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

    const trimmedAnswerId = answerId.trim();
    const trimmedQuestionId = questionId.trim();

    const existingAnswer = await db.query.dataRoomAnswer.findFirst({
      columns: {
        id: true,
        answer: true,
        status: true,
      },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, trimmedAnswerId),
            eq(t.questionId, trimmedQuestionId),
            exists(
              sql`(select 1 from ${dataRoomQuestion} q join ${dataRoom} r on r.id = q."dataRoomId" where q.id = ${t.questionId} and q."dataRoomId" = ${dataRoomId} and r."organizationId" = ${finalOrganizationId})`,
            ),
          ),
      },
      with: {
        dataRoomQuestion: {
          columns: {
            id: true,
            question: true,
            status: true,
          },
          with: {
            dataRoom: {
              columns: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
    });

    if (!existingAnswer) {
      return {
        success: false,
        error: "Answer not found or access denied",
      };
    }
    if (existingAnswer.dataRoomQuestion.status === "CLOSED") {
      return {
        success: false,
        error: "Cannot update answer for a closed question",
      };
    }

    const updateFields: {
      answer?: string | undefined;
      status?: "DRAFT" | "PUBLISHED" | undefined;
      publishedAt?: Date | null | undefined;
      updatedAt?: Date | undefined;
    } = {};

    let answerChanged = false;
    if (answer !== undefined) {
      if (typeof answer !== "string") {
        return {
          success: false,
          error: "Answer must be a string",
        };
      }
      const trimmedAnswer = answer.trim();
      if (!trimmedAnswer) {
        return {
          success: false,
          error: "Answer cannot be empty",
        };
      }
      if (trimmedAnswer.length > 10000) {
        return {
          success: false,
          error: "Answer cannot exceed 10000 characters",
        };
      }
      updateFields.answer = encText(trimmedAnswer);
      answerChanged = trimmedAnswer !== decText(existingAnswer.answer);
    }

    if (status !== undefined) {
      const validAnswerStatuses: Record<string, string[]> = {
        DRAFT: ["PUBLISHED"],
        PUBLISHED: ["DRAFT"],
      };

      const currentAnswerStatus = existingAnswer.status;
      const allowedNextStatuses =
        validAnswerStatuses[currentAnswerStatus] || [];

      if (!allowedNextStatuses.includes(status)) {
        return {
          success: false,
          error: `Cannot transition answer from ${currentAnswerStatus} to ${status}. Valid transitions: ${allowedNextStatuses.join(", ")}`,
        };
      }

      updateFields.status = status;

      if (status === "PUBLISHED" && existingAnswer.status !== "PUBLISHED") {
        updateFields.publishedAt = new Date();
        // FAQ publish happens inside the answer tx below (atomicity): a
        // failed answer update must not leave the question FAQ-published.
      }

      if (status !== "PUBLISHED" && existingAnswer.status === "PUBLISHED") {
        updateFields.publishedAt = null;
      }
    }

    if (Object.keys(updateFields).length === 0) {
      return {
        success: false,
        error: "No valid fields provided to update",
      };
    }

    updateFields.updatedAt = new Date();

    const statusChangedToPublished =
      status === "PUBLISHED" && existingAnswer.status !== "PUBLISHED";

    const existingQuestionText = decText(
      existingAnswer.dataRoomQuestion.question,
    );

    const completed = await db.transaction(async (tx) => {
      await lockWritableRoomTx(
        tx,
        existingAnswer.dataRoomQuestion.dataRoom.id,
        finalOrganizationId,
      );
      const [lockedQuestion] = await tx
        .select({ status: dataRoomQuestion.status })
        .from(dataRoomQuestion)
        .where(eq(dataRoomQuestion.id, trimmedQuestionId))
        .for("update")
        .limit(1);
      if (lockedQuestion?.status === "CLOSED") {
        throw new Error("Cannot update answer for a closed question");
      }
      const [freshAnswer] = await tx
        .select({ status: dataRoomAnswer.status })
        .from(dataRoomAnswer)
        .where(eq(dataRoomAnswer.id, trimmedAnswerId))
        .for("update")
        .limit(1);
      const freshStatus = freshAnswer?.status ?? existingAnswer.status;
      const freshStatusChangedToPublished =
        status === "PUBLISHED" && freshStatus !== "PUBLISHED";
      if (status === "PUBLISHED" && freshStatus !== "PUBLISHED") {
        updateFields.publishedAt = new Date();
      } else if (
        status !== undefined &&
        status !== "PUBLISHED" &&
        freshStatus === "PUBLISHED"
      ) {
        updateFields.publishedAt = null;
      }
      const [updated] = await tx
        .update(dataRoomAnswer)
        .set(updateFields)
        .where(
          and(
            eq(dataRoomAnswer.id, trimmedAnswerId),
            eq(dataRoomAnswer.questionId, trimmedQuestionId),
          ),
        )
        .returning({
          id: dataRoomAnswer.id,
          answer: dataRoomAnswer.answer,
        });

      if (!updated) return null;

      if (freshStatusChangedToPublished && params.publish === true) {
        // FAQ visibility is determined by question.isPublished, not answer status.
        await tx
          .update(dataRoomQuestion)
          .set({
            status: "ANSWERED",
            answeredAt: new Date(),
            isPublished: true,
            publishedAt: new Date(),
            publishedById: context.user.id,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(dataRoomQuestion.id, trimmedQuestionId),
              ne(dataRoomQuestion.status, "CLOSED"),
            ),
          );
      }
      if (freshStatus === "PUBLISHED" && status !== "PUBLISHED") {
        // Last published answer flipped away: unpublish the thread so the
        // isPublished + zero-published-answers invariant cannot persist. Lock
        // the question first: concurrent unpublishes would otherwise both skip.
        await tx
          .select({ id: dataRoomQuestion.id })
          .from(dataRoomQuestion)
          .where(eq(dataRoomQuestion.id, trimmedQuestionId))
          .for("update");
        const [remaining] = await tx
          .select({ value: count() })
          .from(dataRoomAnswer)
          .where(
            and(
              eq(dataRoomAnswer.questionId, trimmedQuestionId),
              eq(dataRoomAnswer.status, "PUBLISHED"),
            ),
          );
        if ((remaining?.value ?? 0) === 0) {
          await tx
            .update(dataRoomQuestion)
            .set({
              isPublished: false,
              publishedAt: null,
              updatedAt: new Date(),
            })
            .where(eq(dataRoomQuestion.id, trimmedQuestionId));
        }
      }

      const dispatch = freshStatusChangedToPublished
        ? await buildQaAnsweredDispatch(tx, {
            organizationId: finalOrganizationId,
            userId: context.user.id,
            dataroom: {
              id: existingAnswer.dataRoomQuestion.dataRoom.id,
              name: existingAnswer.dataRoomQuestion.dataRoom.name,
            },
            question: {
              id: existingAnswer.dataRoomQuestion.id,
              text: existingQuestionText,
            },
            answer: {
              id: updated.id,
              text:
                answer !== undefined ? answer.trim() : decText(updated.answer),
            },
            answeredBy: {
              id: context.user.id,
              email: context.user.email,
              name: context.user.name,
            },
          })
        : null;
      return { answer: updated, dispatch };
    });

    if (!completed) {
      return {
        success: false,
        error: "Answer not found or access denied",
      };
    }
    const { answer: updatedAnswer, dispatch: answeredDispatch } = completed;

    // Email the viewer when the answer status flips to PUBLISHED (send the response, not just the
    // publish) and the question came from a viewer. A DRAFT→PUBLISHED status flip is required.
    if (statusChangedToPublished) {
      const answerForEmail =
        answer !== undefined ? answer.trim() : decText(updatedAnswer.answer);

      waitUntil(
        sendQuestionAnsweredEmail({
          questionId: trimmedQuestionId,
          answer: answerForEmail,
        }).catch((error: unknown) => {
          console.error(
            "Failed to send question answered notification:",
            error,
          );
        }),
      );
      waitUntil(
        emit("question:answered", () =>
          notifyQuestionAnswered(
            trimmedQuestionId,
            updatedAnswer.id,
            answerForEmail,
          ),
        ),
      );

      if (answeredDispatch) {
        enqueueWebhooks(finalOrganizationId, answeredDispatch);
      }

      auditQuestionAnswered({
        organizationId: finalOrganizationId,
        dataRoomId,
        user: context.user,
        question: {
          id: existingAnswer.dataRoomQuestion.id,
          text: existingQuestionText,
        },
      });
    } else if (
      answerChanged ||
      (status !== undefined && status !== existingAnswer.status)
    ) {
      auditAnswerUpdated({
        organizationId: finalOrganizationId,
        dataRoomId,
        user: context.user,
        question: {
          id: existingAnswer.dataRoomQuestion.id,
          text: existingQuestionText,
        },
        metadata: {
          previousAnswerStatus: existingAnswer.status,
          ...(status !== undefined ? { answerStatus: status } : {}),
        },
      });
    }

    return {
      success: true,
      data: { id: updatedAnswer.id },
    };
  },
  { minRole: "member" },
);

/** Cannot delete the last published answer while the question is published. */
export const deleteAnswer = withActionAuthAndOrg<AnswerDeleteOptions, void>(
  async (
    context: OrgActionContext,
    params: AnswerDeleteOptions,
  ): Promise<ActionOutcome<void>> => {
    const {
      answerId: rawAnswerId,
      questionId: rawQuestionId,
      dataRoomId: rawDataRoomId,
    } = params;

    if (
      !rawAnswerId ||
      typeof rawAnswerId !== "string" ||
      rawAnswerId.trim().length === 0
    ) {
      return {
        success: false,
        error: "Answer ID is required",
      };
    }

    if (
      !rawQuestionId ||
      typeof rawQuestionId !== "string" ||
      rawQuestionId.trim().length === 0
    ) {
      return {
        success: false,
        error: "Question ID is required",
      };
    }

    if (
      !rawDataRoomId ||
      typeof rawDataRoomId !== "string" ||
      rawDataRoomId.trim().length === 0
    ) {
      return {
        success: false,
        error: "Data room ID is required",
      };
    }

    const finalOrganizationId = context.organization.id;

    const trimmedAnswerId = rawAnswerId.trim();
    const trimmedQuestionId = rawQuestionId.trim();
    const trimmedDataRoomId = rawDataRoomId.trim();
    const roomError = await qaRoomAccessError(context, trimmedDataRoomId);
    if (roomError) return { success: false, error: roomError };

    const existingAnswer = await db.query.dataRoomAnswer.findFirst({
      columns: {
        id: true,
        status: true,
      },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, trimmedAnswerId),
            eq(t.questionId, trimmedQuestionId),
            exists(
              sql`(select 1 from ${dataRoomQuestion} q join ${dataRoom} r on r.id = q."dataRoomId" where q.id = ${t.questionId} and q."dataRoomId" = ${trimmedDataRoomId} and r."organizationId" = ${finalOrganizationId})`,
            ),
          ),
      },
      with: {
        dataRoomQuestion: {
          columns: {
            id: true,
            question: true,
            isPublished: true,
          },
          with: {
            dataRoom: {
              columns: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
    });

    if (!existingAnswer) {
      return {
        success: false,
        error: "Answer not found or access denied",
      };
    }

    // Lock the question row: concurrent deletes of the last two published
    // answers must serialize so the recount sees the sibling's delete.
    await db.transaction(async (tx) => {
      await lockWritableRoomTx(tx, trimmedDataRoomId, finalOrganizationId);
      const [question] = await tx
        .select({ isPublished: dataRoomQuestion.isPublished })
        .from(dataRoomQuestion)
        .where(eq(dataRoomQuestion.id, trimmedQuestionId))
        .for("update")
        .limit(1);
      // Fresh status under lock: the pre-tx read can miss a concurrent
      // publish, which would bypass the last-published-answer guard.
      const [freshAnswer] = await tx
        .select({ status: dataRoomAnswer.status })
        .from(dataRoomAnswer)
        .where(eq(dataRoomAnswer.id, trimmedAnswerId))
        .for("update")
        .limit(1);
      const freshStatus = freshAnswer?.status ?? existingAnswer.status;
      if (question?.isPublished && freshStatus === "PUBLISHED") {
        const countRows = await tx
          .select({ value: count() })
          .from(dataRoomAnswer)
          .where(
            and(
              eq(dataRoomAnswer.questionId, trimmedQuestionId),
              eq(dataRoomAnswer.status, "PUBLISHED"),
            ),
          );
        const publishedAnswerCount = countRows[0]?.value ?? 0;
        if (publishedAnswerCount <= 1) {
          throw new ApiError({
            code: "bad_request",
            message:
              "Cannot delete the last published answer from a published question",
          });
        }
      }
      await tx
        .delete(dataRoomAnswer)
        .where(
          and(
            eq(dataRoomAnswer.id, trimmedAnswerId),
            eq(dataRoomAnswer.questionId, trimmedQuestionId),
          ),
        );
    });

    auditAnswerDeleted({
      organizationId: finalOrganizationId,
      dataRoomId: trimmedDataRoomId,
      user: context.user,
      question: {
        id: existingAnswer.dataRoomQuestion.id,
        text: decText(existingAnswer.dataRoomQuestion.question),
      },
    });

    return {
      success: true,
      data: undefined,
    };
  },
  { minRole: "member" },
);
