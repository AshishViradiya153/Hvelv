import type { ReactNode } from "react";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";

import type { NotificationKind } from "@/features/notifications/shared/kinds.ts";

import type { NotificationItemCategory } from "./hooks/useNotifications";

/** Display order for every surface that lists categories. */
export const CATEGORY_ORDER = [
  "QA_TASKS",
  "AGREEMENTS",
  "VIEWS",
  "UPLOADS",
  "SHARING",
  "BILLING",
  "SYSTEM",
] as const satisfies readonly NotificationItemCategory[];

/** Single source for category labels. */
const CATEGORY_LABELS: Record<
  NotificationItemCategory | "all",
  MessageDescriptor
> = {
  QA_TASKS: msg`Questions & tasks`,
  AGREEMENTS: msg`Agreements`,
  VIEWS: msg`Views`,
  UPLOADS: msg`Uploads`,
  SHARING: msg`Sharing`,
  BILLING: msg`Billing`,
  SYSTEM: msg`System`,
  all: msg`All`,
};

function CategoryLabelText({
  category,
}: {
  category: NotificationItemCategory | "all";
}) {
  const { t } = useLingui();
  return t(CATEGORY_LABELS[category]);
}

export function categoryLabel(
  category: NotificationItemCategory | "all",
): ReactNode {
  return <CategoryLabelText category={category} />;
}

/** Descriptor form for callers that need the label as a string. */
export function categoryLabelText(
  category: NotificationItemCategory | "all",
): MessageDescriptor {
  return CATEGORY_LABELS[category];
}

/** Preference titles per kind. */
const KIND_LABELS: Record<NotificationKind, MessageDescriptor> = {
  VIEW_DOCUMENT: msg`Document views`,
  VIEW_DATAROOM: msg`Dataroom views`,
  DOWNLOAD: msg`Downloads`,
  QUESTION_ASKED: msg`New questions`,
  QUESTION_ANSWERED: msg`New answers`,
  QUESTION_ASSIGNED: msg`Question assignments`,
  QUESTION_STATUS: msg`Question status changes`,
  TASK_ASSIGNED: msg`Task assignments`,
  TASK_COMMENTED: msg`Task comments & mentions`,
  TASK_STATUS: msg`Task status changes`,
  TASK_DUE: msg`Tasks due`,
  TASK_OVERDUE: msg`Overdue tasks`,
  SUBMISSION_RECEIVED: msg`New submissions`,
  SUBMISSION_APPROVED: msg`Submissions approved`,
  SUBMISSION_REJECTED: msg`Submissions rejected`,
  AGREEMENT_ACCEPTED: msg`Agreements`,
  MEMBER_JOINED: msg`New members`,
  MEMBER_ROLE_CHANGED: msg`Role changes`,
  CAMPAIGN_DONE: msg`Invitations sent`,
  LINK_EXPIRING: msg`Link expiry warnings`,
  FILE_UPLOADED: msg`File uploads`,
  UPLOAD_BATCH_DONE: msg`Upload summaries`,
  TRIAL_ENDING: msg`Trial ending`,
  TRIAL_ENDED: msg`Trial ended`,
  SUBSCRIPTION_CHANGED: msg`Subscription changes`,
  SEAT_LIMIT: msg`Seat limits`,
  BULK_READY: msg`Exports ready`,
  BULK_FAILED: msg`Exports failed`,
  ONBOARDING_NUDGE: msg`Setup tips`,
  DOMAIN_INVALID: msg`Domain problems`,
  WEBHOOK_DISABLED: msg`Webhook disabled`,
  SECURITY_ALERT: msg`Security alerts`,
  AUDIT_EVENT: msg`Account activity alerts`,
  WEBHOOK_FAILURE: msg`Webhook delivery failures`,
  ROOM_MEMBER_ADDED: msg`Dataroom members added`,
  ROOM_MEMBER_REMOVED: msg`Dataroom members removed`,
  LINK_DISABLED: msg`Links disabled`,
  LINK_EXPIRED: msg`Links expired`,
  INVITE_BOUNCED: msg`Bounced invitations`,
  ROOM_ARCHIVED: msg`Datarooms archived`,
  ROOM_UNARCHIVED: msg`Datarooms restored`,
  DOCUMENT_STORAGE_LIMIT: msg`Document storage limits`,
  DOCUMENT_PROCESSING_FAILED: msg`Document processing failures`,
  DOMAIN_VERIFIED: msg`Domain verifications`,
  PAYMENT_FAILED: msg`Payment failures`,
};

function KindLabelText({ kind }: { kind: NotificationKind }) {
  const { t } = useLingui();
  return t(KIND_LABELS[kind]);
}

export function kindLabel(kind: NotificationKind): ReactNode {
  return <KindLabelText kind={kind} />;
}

export function kindLabelText(kind: NotificationKind): MessageDescriptor {
  return KIND_LABELS[kind];
}
