import type { BoardItemRequestStatus } from "@hvelv/db/enums";

export const REQUEST_STATUSES = [
  "REQUESTED",
  "SUBMITTED",
  "UNDER_REVIEW",
  "APPROVED",
  "WAIVED",
  "CANCELLED",
] as const;

export type RequestStatus = BoardItemRequestStatus;

export const SUBMISSION_STATUSES = [
  "PENDING_REVIEW",
  "APPROVED",
  "REJECTED",
  "SUPERSEDED",
] as const;

export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

export const FIRM_CLOSED: ReadonlySet<RequestStatus> = new Set([
  "APPROVED",
  "WAIVED",
  "CANCELLED",
]);

export function effectiveRequestStatus(
  status: RequestStatus | null | undefined,
): RequestStatus {
  return status ?? "REQUESTED";
}

export function countsTowardProgress(
  status: RequestStatus | null | undefined,
): boolean {
  const s = effectiveRequestStatus(status);
  return s !== "WAIVED" && s !== "CANCELLED";
}

export function firmClosed(status: RequestStatus | null | undefined): boolean {
  return FIRM_CLOSED.has(effectiveRequestStatus(status));
}

export function viewerDone(
  submissionStatus: SubmissionStatus | null | undefined,
): boolean {
  return (
    submissionStatus === "PENDING_REVIEW" || submissionStatus === "APPROVED"
  );
}

export function viewerUploadLocked(
  submissionStatus: SubmissionStatus | null | undefined,
): boolean {
  return viewerDone(submissionStatus);
}

export function afterViewerUpload(
  current: RequestStatus | null | undefined,
): RequestStatus {
  const s = effectiveRequestStatus(current);
  if (firmClosed(s)) return s;
  if (s === "UNDER_REVIEW") return "UNDER_REVIEW";
  return "SUBMITTED";
}

export function afterStartReview(
  current: RequestStatus | null | undefined,
): RequestStatus {
  const s = effectiveRequestStatus(current);
  if (s === "SUBMITTED") return "UNDER_REVIEW";
  return s;
}

/** Firm opens review UI: SUBMITTED + pending → write UNDER_REVIEW once (not on get). */
export function shouldStartReviewOnOpen(
  requestStatus: RequestStatus | null | undefined,
  hasPendingSubmission: boolean,
): boolean {
  return (
    hasPendingSubmission &&
    effectiveRequestStatus(requestStatus) === "SUBMITTED"
  );
}

export type RemainingSubs = {
  /** Other PENDING_REVIEW rows still on the item after this decision. */
  pending: number;
  /** REJECTED rows still on the item after this decision. */
  rejected: number;
};

export function afterApproveSubmission(
  current: RequestStatus | null | undefined,
  remaining: RemainingSubs,
): RequestStatus {
  const s = effectiveRequestStatus(current);
  if (firmClosed(s)) return s;
  if (remaining.pending > 0) return "UNDER_REVIEW";
  if (remaining.rejected > 0) return "REQUESTED";
  return "APPROVED";
}

export function afterRejectSubmission(
  current: RequestStatus | null | undefined,
  remaining: Pick<RemainingSubs, "pending">,
): RequestStatus {
  const s = effectiveRequestStatus(current);
  if (firmClosed(s)) return s;
  if (remaining.pending > 0) return "UNDER_REVIEW";
  return "REQUESTED";
}

export function afterCloseRequest(): RequestStatus {
  return "APPROVED";
}

export function afterWaive(): RequestStatus {
  return "WAIVED";
}

export function canFirmWaive(
  status: RequestStatus | null | undefined,
): boolean {
  return !firmClosed(status);
}

export function canFirmClose(
  status: RequestStatus | null | undefined,
): boolean {
  return !firmClosed(status);
}

export function canFirmReview(
  status: RequestStatus | null | undefined,
): boolean {
  const s = effectiveRequestStatus(status);
  return s === "SUBMITTED" || s === "UNDER_REVIEW";
}
