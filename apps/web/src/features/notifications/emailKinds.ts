import type { NotificationKind } from "@/features/notifications/shared/kinds.ts";

/** Dedicated-sender kinds; generic fan-out must never duplicate them. */
export const DEDICATED_EMAIL_KINDS = [
  "VIEW_DOCUMENT",
  "VIEW_DATAROOM",
  "FILE_UPLOADED",
  "UPLOAD_BATCH_DONE",
  "QUESTION_ASKED",
  "DOMAIN_INVALID",
] as const satisfies readonly NotificationKind[];

/** Every kind with an email channel (dedicated + generic). */
export const EMAIL_KINDS = [
  ...DEDICATED_EMAIL_KINDS,
  "QUESTION_ANSWERED",
  "QUESTION_ASSIGNED",
  "QUESTION_STATUS",
  "TASK_ASSIGNED",
  "TASK_COMMENTED",
  "TASK_STATUS",
  "TASK_DUE",
  "TASK_OVERDUE",
  "SUBMISSION_RECEIVED",
  "SUBMISSION_APPROVED",
  "SUBMISSION_REJECTED",
  "AGREEMENT_ACCEPTED",
  "MEMBER_JOINED",
  "MEMBER_ROLE_CHANGED",
  "ROOM_MEMBER_ADDED",
  "ROOM_MEMBER_REMOVED",
  "ROOM_ARCHIVED",
  "ROOM_UNARCHIVED",
  "LINK_EXPIRING",
  "LINK_EXPIRED",
  "LINK_DISABLED",
  // Billing & operational (security alerts stay on their dedicated auth path)
  "TRIAL_ENDING",
  "TRIAL_ENDED",
  "SUBSCRIPTION_CHANGED",
  "SEAT_LIMIT",
  "AUDIT_EVENT",
  "WEBHOOK_FAILURE",
  "DOCUMENT_STORAGE_LIMIT",
  "DOCUMENT_PROCESSING_FAILED",
  "DOMAIN_VERIFIED",
  "PAYMENT_FAILED",
] as const satisfies readonly NotificationKind[];

/** Default-on email kinds; all others start in-app only. */
export const DEFAULT_EMAIL_KINDS = [
  "VIEW_DOCUMENT",
  "VIEW_DATAROOM",
  "FILE_UPLOADED",
  "UPLOAD_BATCH_DONE",
  "QUESTION_ASKED",
  "QUESTION_ANSWERED",
  "SUBMISSION_RECEIVED",
  "DOMAIN_INVALID",
  "TRIAL_ENDING",
  "TRIAL_ENDED",
  "SUBSCRIPTION_CHANGED",
  "SEAT_LIMIT",
  "AUDIT_EVENT",
  "WEBHOOK_FAILURE",
  "DOCUMENT_STORAGE_LIMIT",
  "DOCUMENT_PROCESSING_FAILED",
  "PAYMENT_FAILED",
] as const satisfies readonly NotificationKind[];

export function defaultEmailForKind(kind: string): boolean {
  return (DEFAULT_EMAIL_KINDS as readonly string[]).includes(kind);
}

/** In-app only: dedicated mail elsewhere, or too high-volume for email. */
export function hasEmailChannel(kind: string): boolean {
  return (EMAIL_KINDS as readonly string[]).includes(kind);
}

export function hasGenericEmailChannel(kind: string): boolean {
  return (
    hasEmailChannel(kind) &&
    !(DEDICATED_EMAIL_KINDS as readonly string[]).includes(kind)
  );
}
