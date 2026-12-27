import "server-only";

import { db, type AnswerStatus, type QuestionStatus } from "@hvelv/db";

export type PublishValidationError = {
  code: "QA_PUBLISH_NO_ANSWER" | "QA_PUBLISH_NOT_ANSWERED";
  message: string;
};

export async function validateQuestionPublish(
  questionId: string,
  currentStatus: QuestionStatus,
): Promise<PublishValidationError | null> {
  const publishedAnswer = await db.query.dataRoomAnswer.findFirst({
    columns: { id: true },
    where: { questionId: questionId.trim(), status: "PUBLISHED" },
  });

  if (!publishedAnswer) {
    return {
      code: "QA_PUBLISH_NO_ANSWER",
      message: "Cannot publish question without a published answer",
    };
  }

  if (currentStatus !== "ANSWERED") {
    return {
      code: "QA_PUBLISH_NOT_ANSWERED",
      message:
        "Cannot publish question. Question status must be ANSWERED to publish",
    };
  }

  return null;
}

export function buildQuestionUpdateFields(params: {
  currentQuestionStatus: QuestionStatus;
  newQuestionStatus: QuestionStatus;
  answerStatus: AnswerStatus;
  publish: boolean;
  userId: string;
}): {
  status?: QuestionStatus | undefined;
  answeredAt?: Date | undefined;
  isPublished?: boolean | undefined;
  publishedAt?: Date | undefined;
  publishedById?: string | undefined;
} {
  const { currentQuestionStatus, newQuestionStatus, answerStatus, userId } =
    params;
  const updateFields: {
    status?: QuestionStatus | undefined;
    answeredAt?: Date | undefined;
    isPublished?: boolean | undefined;
    publishedAt?: Date | undefined;
    publishedById?: string | undefined;
  } = {};

  if (
    currentQuestionStatus === "OPEN" ||
    currentQuestionStatus === "IN_PROGRESS"
  ) {
    updateFields.status = newQuestionStatus;
    if (newQuestionStatus === "ANSWERED") {
      updateFields.answeredAt = new Date();
    }
  }

  if (
    params.publish &&
    answerStatus === "PUBLISHED" &&
    newQuestionStatus === "ANSWERED"
  ) {
    updateFields.isPublished = true;
    updateFields.publishedAt = new Date();
    updateFields.publishedById = userId;
  }

  return updateFields;
}
