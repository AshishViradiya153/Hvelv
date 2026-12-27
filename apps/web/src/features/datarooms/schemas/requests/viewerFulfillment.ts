import type { ChecklistAction, ChecklistSubmission } from "./checklistTypes";
import {
  countsTowardProgress,
  viewerDone,
  type RequestStatus,
  type SubmissionStatus,
} from "./requestStatus";

function actionRequiresFulfillment(action: ChecklistAction): boolean {
  return action.type === "FILE_UPLOAD";
}

export function viewerFulfilled(input: {
  action: ChecklistAction;
  latestSubmission: ChecklistSubmission | null | undefined;
}): boolean {
  if (input.action.type !== "FILE_UPLOAD") return false;
  return viewerDone(input.latestSubmission?.status);
}

export function requiredProgress(
  items: ReadonlyArray<{
    requestStatus: RequestStatus | null | undefined;
    action: ChecklistAction;
    latestSubmission?: { status: SubmissionStatus } | null | undefined;
  }>,
): { total: number; done: number } {
  let total = 0;
  let done = 0;
  for (const item of items) {
    if (!countsTowardProgress(item.requestStatus)) continue;
    if (!actionRequiresFulfillment(item.action)) continue;
    total += 1;
    if (viewerDone(item.latestSubmission?.status)) done += 1;
  }
  return { total, done };
}

export function uploadNodeIdOf(action: ChecklistAction): string | null {
  return action.type === "FILE_UPLOAD" ? action.uploadNodeId : null;
}
