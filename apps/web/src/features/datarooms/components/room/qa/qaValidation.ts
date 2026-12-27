import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { invalidateRoomQa } from "@/lib/query/invalidation";

import { QA_VALIDATION_MESSAGES } from "./messageOptions";

export type AnswerValues = {
  answer: string;
};

export const MAX_ANSWER_LENGTH = 10000;
export const MAX_QUESTION_LENGTH = 2000;

export function validateAnswerInput(
  answer: string,
  action: "draft" | "save" | "save_and_publish",
  translate: MsgTr,
): { isValid: boolean; error?: string | undefined } {
  const trimmedAnswer = answer.trim() || "";

  if (action === "draft") {
    if (trimmedAnswer.length === 0) {
      return {
        isValid: false,
        error: translate(QA_VALIDATION_MESSAGES.ANSWER_REQUIRED_DRAFT),
      };
    }
  } else if (trimmedAnswer.length === 0) {
    return {
      isValid: false,
      error: translate(QA_VALIDATION_MESSAGES.ANSWER_REQUIRED),
    };
  }

  return { isValid: true };
}

export async function invalidateQACache(
  organizationSlug: string,
  dataRoomId: string,
): Promise<void> {
  await invalidateRoomQa(organizationSlug, dataRoomId);
}

export function shouldOpenResponseDialog(result: {
  error?: string | undefined;
  code?: string | undefined;
}): boolean {
  return (
    result.code === "QA_PUBLISH_NO_ANSWER" ||
    result.code === "QA_PUBLISH_NOT_ANSWERED"
  );
}
