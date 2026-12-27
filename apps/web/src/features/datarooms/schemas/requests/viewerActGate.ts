import {
  firmClosed,
  viewerUploadLocked,
  type RequestStatus,
  type SubmissionStatus,
} from "./requestStatus";

export type ViewerActBlock =
  | { ok: true }
  | {
      ok: false;
      code: "request_closed" | "request_past_due" | "request_already_submitted";
      message: string;
    };

export function isDueDateElapsed(
  dueAt: string | Date | null | undefined,
  now: number = Date.now(),
): boolean {
  if (dueAt == null) return false;
  const start =
    dueAt instanceof Date ? dueAt.getTime() : Date.parse(String(dueAt));
  if (Number.isNaN(start)) return false;
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  return now >= end.getTime();
}

export function canViewerAct(input: {
  requestStatus: RequestStatus | null | undefined;
  dueAt: string | Date | null | undefined;
  now?: number | undefined;
}): ViewerActBlock {
  if (firmClosed(input.requestStatus)) {
    return {
      ok: false,
      code: "request_closed",
      message: "This request is complete.",
    };
  }
  if (isDueDateElapsed(input.dueAt, input.now ?? Date.now())) {
    return {
      ok: false,
      code: "request_past_due",
      message: "This task is past its due date.",
    };
  }
  return { ok: true };
}

export function viewerActionsOpen(input: {
  requestStatus: RequestStatus | null | undefined;
  dueAt: string | Date | null | undefined;
  now?: number | undefined;
}): boolean {
  return canViewerAct(input).ok;
}

export function canViewerUpload(input: {
  requestStatus: RequestStatus | null | undefined;
  dueAt: string | Date | null | undefined;
  latestSubmissionStatus?: SubmissionStatus | null | undefined;
  now?: number | undefined;
}): ViewerActBlock {
  const act = canViewerAct(input);
  if (!act.ok) return act;
  if (viewerUploadLocked(input.latestSubmissionStatus)) {
    return {
      ok: false,
      code: "request_already_submitted",
      message:
        input.latestSubmissionStatus === "APPROVED"
          ? "This file was already approved."
          : "Your file is awaiting review.",
    };
  }
  return { ok: true };
}

export function viewerUploadOpen(input: {
  requestStatus: RequestStatus | null | undefined;
  dueAt: string | Date | null | undefined;
  latestSubmissionStatus?: SubmissionStatus | null | undefined;
  now?: number | undefined;
}): boolean {
  return canViewerUpload(input).ok;
}
