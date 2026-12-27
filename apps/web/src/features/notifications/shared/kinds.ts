import type { NotificationCategory, NotificationKind } from "@hvelv/db/enums";

export type { NotificationKind };

interface KindMeta {
  category: NotificationCategory;
  expiryDays: number;
}

const VIEW_EXPIRY = 90;
const DEFAULT_EXPIRY = 180;

const KIND_META: Record<NotificationKind, KindMeta> = {
  VIEW_DOCUMENT: { category: "VIEWS", expiryDays: VIEW_EXPIRY },
  VIEW_DATAROOM: { category: "VIEWS", expiryDays: VIEW_EXPIRY },
  DOWNLOAD: { category: "VIEWS", expiryDays: VIEW_EXPIRY },
  // QA_TASKS: directed at the reader first, then activity, then status noise.
  TASK_ASSIGNED: { category: "QA_TASKS", expiryDays: DEFAULT_EXPIRY },
  TASK_DUE: { category: "QA_TASKS", expiryDays: DEFAULT_EXPIRY },
  TASK_OVERDUE: { category: "QA_TASKS", expiryDays: DEFAULT_EXPIRY },
  QUESTION_ASSIGNED: { category: "QA_TASKS", expiryDays: DEFAULT_EXPIRY },
  QUESTION_ASKED: { category: "QA_TASKS", expiryDays: DEFAULT_EXPIRY },
  QUESTION_ANSWERED: { category: "QA_TASKS", expiryDays: DEFAULT_EXPIRY },
  TASK_COMMENTED: { category: "QA_TASKS", expiryDays: DEFAULT_EXPIRY },
  SUBMISSION_RECEIVED: { category: "QA_TASKS", expiryDays: DEFAULT_EXPIRY },
  QUESTION_STATUS: { category: "QA_TASKS", expiryDays: DEFAULT_EXPIRY },
  TASK_STATUS: { category: "QA_TASKS", expiryDays: DEFAULT_EXPIRY },
  SUBMISSION_APPROVED: { category: "QA_TASKS", expiryDays: DEFAULT_EXPIRY },
  SUBMISSION_REJECTED: { category: "QA_TASKS", expiryDays: DEFAULT_EXPIRY },
  AGREEMENT_ACCEPTED: { category: "AGREEMENTS", expiryDays: DEFAULT_EXPIRY },
  // SHARING: warnings that need action first, then people, then confirmations.
  LINK_EXPIRING: { category: "SHARING", expiryDays: DEFAULT_EXPIRY },
  LINK_EXPIRED: { category: "SHARING", expiryDays: DEFAULT_EXPIRY },
  LINK_DISABLED: { category: "SHARING", expiryDays: DEFAULT_EXPIRY },
  INVITE_BOUNCED: { category: "SHARING", expiryDays: DEFAULT_EXPIRY },
  MEMBER_JOINED: { category: "SHARING", expiryDays: DEFAULT_EXPIRY },
  MEMBER_ROLE_CHANGED: { category: "SHARING", expiryDays: DEFAULT_EXPIRY },
  ROOM_MEMBER_ADDED: { category: "SHARING", expiryDays: DEFAULT_EXPIRY },
  ROOM_MEMBER_REMOVED: { category: "SHARING", expiryDays: DEFAULT_EXPIRY },
  CAMPAIGN_DONE: { category: "SHARING", expiryDays: DEFAULT_EXPIRY },
  ROOM_ARCHIVED: { category: "SHARING", expiryDays: DEFAULT_EXPIRY },
  ROOM_UNARCHIVED: { category: "SHARING", expiryDays: DEFAULT_EXPIRY },
  FILE_UPLOADED: { category: "UPLOADS", expiryDays: DEFAULT_EXPIRY },
  UPLOAD_BATCH_DONE: { category: "UPLOADS", expiryDays: DEFAULT_EXPIRY },
  TRIAL_ENDING: { category: "BILLING", expiryDays: DEFAULT_EXPIRY },
  TRIAL_ENDED: { category: "BILLING", expiryDays: DEFAULT_EXPIRY },
  SUBSCRIPTION_CHANGED: { category: "BILLING", expiryDays: DEFAULT_EXPIRY },
  SEAT_LIMIT: { category: "BILLING", expiryDays: DEFAULT_EXPIRY },
  // SYSTEM: critical first, then failures, then completions and tips.
  SECURITY_ALERT: { category: "SYSTEM", expiryDays: DEFAULT_EXPIRY },
  AUDIT_EVENT: { category: "SYSTEM", expiryDays: DEFAULT_EXPIRY },
  WEBHOOK_FAILURE: { category: "SYSTEM", expiryDays: DEFAULT_EXPIRY },
  BULK_FAILED: { category: "SYSTEM", expiryDays: DEFAULT_EXPIRY },
  DOMAIN_INVALID: { category: "SYSTEM", expiryDays: DEFAULT_EXPIRY },
  WEBHOOK_DISABLED: { category: "SYSTEM", expiryDays: DEFAULT_EXPIRY },
  BULK_READY: { category: "SYSTEM", expiryDays: DEFAULT_EXPIRY },
  ONBOARDING_NUDGE: { category: "SYSTEM", expiryDays: DEFAULT_EXPIRY },
  DOCUMENT_STORAGE_LIMIT: { category: "BILLING", expiryDays: DEFAULT_EXPIRY },
  DOCUMENT_PROCESSING_FAILED: {
    category: "UPLOADS",
    expiryDays: DEFAULT_EXPIRY,
  },
  DOMAIN_VERIFIED: { category: "SHARING", expiryDays: DEFAULT_EXPIRY },
  PAYMENT_FAILED: { category: "BILLING", expiryDays: DEFAULT_EXPIRY },
};

export const NOTIFICATION_KINDS = Object.keys(KIND_META) as NotificationKind[];

export const NOTIFICATION_CATEGORIES = [
  "VIEWS",
  "QA_TASKS",
  "AGREEMENTS",
  "SHARING",
  "UPLOADS",
  "BILLING",
  "SYSTEM",
] as const satisfies readonly NotificationCategory[];

export interface KindEntry {
  kind: NotificationKind;
  category: NotificationCategory;
}

/** Static shape the preferences panel renders; computed once, never per request. */
export const KIND_CATALOG: readonly KindEntry[] = NOTIFICATION_KINDS.map(
  (kind) => ({ kind, category: KIND_META[kind].category }),
);

export function metaFor(kind: NotificationKind): KindMeta {
  const meta = KIND_META[kind];
  return meta;
}

export function expiryFor(kind: NotificationKind, from = new Date()): Date {
  return new Date(
    from.getTime() + metaFor(kind).expiryDays * 24 * 60 * 60 * 1000,
  );
}
