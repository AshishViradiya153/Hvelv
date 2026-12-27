"use server";

import { getRoomQaAttachOptions as getRoomQaAttachOptionsImpl } from "./roomQaAttach";
import {
  createAnswer as createAnswerImpl,
  createQAWithAnswer as createQAWithAnswerImpl,
  deleteAnswer as deleteAnswerImpl,
  updateAnswer as updateAnswerImpl,
  updateQuestion as updateQuestionImpl,
} from "./roomQaManage";
import { createViewerQuestion as createViewerQuestionImpl } from "./roomQaViewer";

export async function createViewerQuestion(
  ...args: Parameters<typeof createViewerQuestionImpl>
) {
  return createViewerQuestionImpl(...args);
}
export async function createAnswer(
  ...args: Parameters<typeof createAnswerImpl>
) {
  return createAnswerImpl(...args);
}
export async function createQAWithAnswer(
  ...args: Parameters<typeof createQAWithAnswerImpl>
) {
  return createQAWithAnswerImpl(...args);
}
export async function deleteAnswer(
  ...args: Parameters<typeof deleteAnswerImpl>
) {
  return deleteAnswerImpl(...args);
}
export async function updateAnswer(
  ...args: Parameters<typeof updateAnswerImpl>
) {
  return updateAnswerImpl(...args);
}
export async function updateQuestion(
  ...args: Parameters<typeof updateQuestionImpl>
) {
  return updateQuestionImpl(...args);
}
export async function getRoomQaAttachOptions(
  ...args: Parameters<typeof getRoomQaAttachOptionsImpl>
) {
  return getRoomQaAttachOptionsImpl(...args);
}
