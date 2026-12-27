"use server";

import { z } from "zod";

import { and, db, eq, exists, inArray, sql } from "@hvelv/db";
import { dataRoom, dataRoomQuestion } from "@hvelv/db/schema";
import { dataroomIdSchema, organizationIdSchema } from "@hvelv/shared/lib/ids";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { lockWritableRoomTx } from "@/features/datarooms/server/rooms/roomLocks";
import { qaRoomAccessError } from "@/lib/actions/room-qa/executors";
import { fromZodError } from "@/lib/api/errors";
import { auditQuestionDeleted } from "@/lib/audit/dataroomQaAudit";
import { decText } from "@/lib/crypto/encrypt";
import { andAll } from "@/lib/db/sqlPredicates";

import { dedupeIds } from "./_bulk";

const deleteQuestionSchema = z.object({
  questionId: z.string().min(1, "Question ID is required"),
  dataRoomId: dataroomIdSchema,
  organizationId: organizationIdSchema,
});

interface QuestionDeleteOptions {
  questionId: string;
  dataRoomId: string;
  organizationId: string;
}

export const deleteQuestion = withActionAuthAndOrg<QuestionDeleteOptions, void>(
  async (
    context: OrgActionContext,
    params: QuestionDeleteOptions,
  ): Promise<ActionOutcome<void>> => {
    const {
      questionId: rawQuestionId,
      dataRoomId: rawDataRoomId,
      organizationId: rawOrganizationId,
    } = params;

    const validationResult = deleteQuestionSchema.safeParse({
      questionId: rawQuestionId,
      dataRoomId: rawDataRoomId,
      organizationId: rawOrganizationId,
    });

    if (!validationResult.success) {
      const zodErrorResponse = fromZodError(validationResult.error);
      return {
        success: false,
        error: zodErrorResponse.error.message,
      };
    }

    const { questionId, dataRoomId } = validationResult.data;

    const finalOrganizationId = context.organization.id;

    const trimmedQuestionId = questionId.trim();
    const trimmedDataRoomId = dataRoomId.trim();
    const roomError = await qaRoomAccessError(context, trimmedDataRoomId);
    if (roomError) return { success: false, error: roomError };

    const question = await db.query.dataRoomQuestion.findFirst({
      columns: { id: true, question: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, trimmedQuestionId),
            eq(t.dataRoomId, trimmedDataRoomId),
            exists(
              sql`(select 1 from ${dataRoom} where ${dataRoom.id} = ${t.dataRoomId} and ${dataRoom.organizationId} = ${finalOrganizationId})`,
            ),
          ),
      },
    });

    if (!question) {
      return {
        success: false,
        error: "Question not found or access denied",
      };
    }

    await db.transaction(async (tx) => {
      await lockWritableRoomTx(tx, trimmedDataRoomId, finalOrganizationId);
      await tx
        .delete(dataRoomQuestion)
        .where(
          and(
            eq(dataRoomQuestion.id, trimmedQuestionId),
            eq(dataRoomQuestion.dataRoomId, trimmedDataRoomId),
          ),
        );
    });

    auditQuestionDeleted({
      organizationId: finalOrganizationId,
      dataRoomId: trimmedDataRoomId,
      user: context.user,
      question: { id: question.id, text: decText(question.question) },
    });

    return {
      success: true,
      data: undefined,
    };
  },
  { minRole: "member" },
);

const deleteQuestionsSchema = z.object({
  questionIds: z
    .array(z.string().min(1, "Question ID is required"))
    .min(1, "At least one question ID is required")
    .max(100, "Too many questions"),
  dataRoomId: dataroomIdSchema,
  organizationId: organizationIdSchema,
});

interface QuestionBulkDeleteOptions {
  questionIds: string[];
  dataRoomId: string;
  organizationId: string;
}

export const deleteQuestions = withActionAuthAndOrg<
  QuestionBulkDeleteOptions,
  void
>(
  async (
    context: OrgActionContext,
    params: QuestionBulkDeleteOptions,
  ): Promise<ActionOutcome<void>> => {
    const {
      questionIds: rawQuestionIds,
      dataRoomId: rawDataRoomId,
      organizationId: rawOrganizationId,
    } = params;

    const validationResult = deleteQuestionsSchema.safeParse({
      questionIds: rawQuestionIds,
      dataRoomId: rawDataRoomId,
      organizationId: rawOrganizationId,
    });

    if (!validationResult.success) {
      const zodErrorResponse = fromZodError(validationResult.error);
      return {
        success: false,
        error: zodErrorResponse.error.message,
      };
    }

    const { questionIds, dataRoomId } = validationResult.data;

    const finalOrganizationId = context.organization.id;

    const trimmedQuestionIds = dedupeIds(questionIds.map((id) => id.trim()));
    const trimmedDataRoomId = dataRoomId.trim();
    const roomError = await qaRoomAccessError(context, trimmedDataRoomId);
    if (roomError) return { success: false, error: roomError };

    const questions = await db.query.dataRoomQuestion.findMany({
      columns: { id: true, question: true },
      where: {
        RAW: (t) =>
          andAll(
            inArray(t.id, trimmedQuestionIds),
            eq(t.dataRoomId, trimmedDataRoomId),
            exists(
              sql`(select 1 from ${dataRoom} where ${dataRoom.id} = ${t.dataRoomId} and ${dataRoom.organizationId} = ${finalOrganizationId})`,
            ),
          ),
      },
    });

    if (questions.length !== trimmedQuestionIds.length) {
      return {
        success: false,
        error: "Some questions were not found or access denied",
      };
    }

    await db.transaction(async (tx) => {
      await lockWritableRoomTx(tx, trimmedDataRoomId, finalOrganizationId);
      await tx
        .delete(dataRoomQuestion)
        .where(
          and(
            inArray(dataRoomQuestion.id, trimmedQuestionIds),
            eq(dataRoomQuestion.dataRoomId, trimmedDataRoomId),
          ),
        );
    });

    for (const question of questions) {
      auditQuestionDeleted({
        organizationId: finalOrganizationId,
        dataRoomId: trimmedDataRoomId,
        user: context.user,
        question: { id: question.id, text: decText(question.question) },
      });
    }

    return {
      success: true,
      data: undefined,
    };
  },
  { minRole: "member" },
);
