"use server";

import {
  createBoardItemComment as createBoardItemCommentImpl,
  deleteBoardItemComment as deleteBoardItemCommentImpl,
  updateBoardItemComment as updateBoardItemCommentImpl,
} from "./comments";
import {
  archiveBoardItem as archiveBoardItemImpl,
  deleteBoardItem as deleteBoardItemImpl,
  duplicateBoardItem as duplicateBoardItemImpl,
  rebalanceBoardItem as rebalanceBoardItemImpl,
  restoreBoardItem as restoreBoardItemImpl,
} from "./itemLifecycle";
import {
  createBoardItem as createBoardItemImpl,
  getBoardItem as getBoardItemImpl,
} from "./items";
import {
  closeBoardRequest as closeBoardRequestImpl,
  reviewBoardSubmission as reviewBoardSubmissionImpl,
  startBoardReview as startBoardReviewImpl,
  waiveBoardItem as waiveBoardItemImpl,
} from "./review";
import {
  createBoardSection as createBoardSectionImpl,
  deleteBoardSection as deleteBoardSectionImpl,
  updateBoardSection as updateBoardSectionImpl,
} from "./sections";
import { updateBoardItem as updateBoardItemImpl } from "./updateItem";

export type { BoardItemSubmissionSummary, BoardSubtaskRecord } from "./shared";

export async function createBoardItem(
  ...args: Parameters<typeof createBoardItemImpl>
) {
  return createBoardItemImpl(...args);
}
export async function getBoardItem(
  ...args: Parameters<typeof getBoardItemImpl>
) {
  return getBoardItemImpl(...args);
}
export async function updateBoardItem(
  ...args: Parameters<typeof updateBoardItemImpl>
) {
  return updateBoardItemImpl(...args);
}
export async function archiveBoardItem(
  ...args: Parameters<typeof archiveBoardItemImpl>
) {
  return archiveBoardItemImpl(...args);
}
export async function deleteBoardItem(
  ...args: Parameters<typeof deleteBoardItemImpl>
) {
  return deleteBoardItemImpl(...args);
}
export async function duplicateBoardItem(
  ...args: Parameters<typeof duplicateBoardItemImpl>
) {
  return duplicateBoardItemImpl(...args);
}
export async function rebalanceBoardItem(
  ...args: Parameters<typeof rebalanceBoardItemImpl>
) {
  return rebalanceBoardItemImpl(...args);
}
export async function restoreBoardItem(
  ...args: Parameters<typeof restoreBoardItemImpl>
) {
  return restoreBoardItemImpl(...args);
}
export async function createBoardItemComment(
  ...args: Parameters<typeof createBoardItemCommentImpl>
) {
  return createBoardItemCommentImpl(...args);
}
export async function deleteBoardItemComment(
  ...args: Parameters<typeof deleteBoardItemCommentImpl>
) {
  return deleteBoardItemCommentImpl(...args);
}
export async function updateBoardItemComment(
  ...args: Parameters<typeof updateBoardItemCommentImpl>
) {
  return updateBoardItemCommentImpl(...args);
}
export async function createBoardSection(
  ...args: Parameters<typeof createBoardSectionImpl>
) {
  return createBoardSectionImpl(...args);
}
export async function deleteBoardSection(
  ...args: Parameters<typeof deleteBoardSectionImpl>
) {
  return deleteBoardSectionImpl(...args);
}
export async function updateBoardSection(
  ...args: Parameters<typeof updateBoardSectionImpl>
) {
  return updateBoardSectionImpl(...args);
}
export async function closeBoardRequest(
  ...args: Parameters<typeof closeBoardRequestImpl>
) {
  return closeBoardRequestImpl(...args);
}
export async function reviewBoardSubmission(
  ...args: Parameters<typeof reviewBoardSubmissionImpl>
) {
  return reviewBoardSubmissionImpl(...args);
}
export async function startBoardReview(
  ...args: Parameters<typeof startBoardReviewImpl>
) {
  return startBoardReviewImpl(...args);
}
export async function waiveBoardItem(
  ...args: Parameters<typeof waiveBoardItemImpl>
) {
  return waiveBoardItemImpl(...args);
}
