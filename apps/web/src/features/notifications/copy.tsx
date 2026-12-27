import type { ReactNode } from "react";
import type { I18n } from "@lingui/core";
import { Trans } from "@lingui/react/macro";

import { decodeBody } from "@/features/notifications/shared/bodies";
import { notificationBodyText } from "@/features/notifications/shared/bodyMessages";
import type { NotificationKind } from "@/features/notifications/shared/kinds.ts";

import type { Notification } from "./hooks/useNotifications";

export interface NotificationCopy {
  title: ReactNode;
  subtext: string | null;
}

const VIEW_TITLE = {
  VIEW_DOCUMENT: <Trans>Document viewed</Trans>,
  VIEW_DATAROOM: <Trans>Dataroom viewed</Trans>,
  DOWNLOAD: <Trans>Document downloaded</Trans>,
  AGREEMENT_ACCEPTED: <Trans>Agreement accepted</Trans>,
  FILE_UPLOADED: <Trans>File uploaded</Trans>,
  UPLOAD_BATCH_DONE: <Trans>Upload finished</Trans>,
  SUBMISSION_RECEIVED: <Trans>New submission</Trans>,
  SUBMISSION_APPROVED: <Trans>Submission approved</Trans>,
  SUBMISSION_REJECTED: <Trans>Submission rejected</Trans>,
  QUESTION_ASKED: <Trans>New question</Trans>,
  QUESTION_ANSWERED: <Trans>New answer</Trans>,
  QUESTION_ASSIGNED: <Trans>Question assigned</Trans>,
  QUESTION_STATUS: <Trans>Question updated</Trans>,
  TASK_ASSIGNED: <Trans>Task assigned</Trans>,
  TASK_COMMENTED: <Trans>New comment</Trans>,
  TASK_STATUS: <Trans>Task updated</Trans>,
  TASK_DUE: <Trans>Task due</Trans>,
  TASK_OVERDUE: <Trans>Task overdue</Trans>,
  MEMBER_JOINED: <Trans>New member</Trans>,
  MEMBER_ROLE_CHANGED: <Trans>Role changed</Trans>,
  CAMPAIGN_DONE: <Trans>Invitations sent</Trans>,
  LINK_EXPIRING: <Trans>Link expiring</Trans>,
  LINK_DISABLED: <Trans>Link disabled</Trans>,
  LINK_EXPIRED: <Trans>Link expired</Trans>,
  INVITE_BOUNCED: <Trans>Invitation bounced</Trans>,
  ROOM_MEMBER_ADDED: <Trans>Dataroom member added</Trans>,
  ROOM_MEMBER_REMOVED: <Trans>Dataroom member removed</Trans>,
  ROOM_ARCHIVED: <Trans>Dataroom archived</Trans>,
  ROOM_UNARCHIVED: <Trans>Dataroom restored</Trans>,
  TRIAL_ENDING: <Trans>Trial ending</Trans>,
  TRIAL_ENDED: <Trans>Trial ended</Trans>,
  SUBSCRIPTION_CHANGED: <Trans>Subscription changed</Trans>,
  SEAT_LIMIT: <Trans>Seat limit reached</Trans>,
  BULK_READY: <Trans>Export ready</Trans>,
  BULK_FAILED: <Trans>Export failed</Trans>,
  ONBOARDING_NUDGE: <Trans>Setup tip</Trans>,
  DOMAIN_INVALID: <Trans>Domain problem</Trans>,
  WEBHOOK_DISABLED: <Trans>Webhook disabled</Trans>,
  SECURITY_ALERT: <Trans>Security alert</Trans>,
  AUDIT_EVENT: <Trans>Account activity</Trans>,
  WEBHOOK_FAILURE: <Trans>Webhook delivery failed</Trans>,
  DOCUMENT_STORAGE_LIMIT: <Trans>Document limit reached</Trans>,
  DOCUMENT_PROCESSING_FAILED: <Trans>Document processing failed</Trans>,
  DOMAIN_VERIFIED: <Trans>Domain verified</Trans>,
  PAYMENT_FAILED: <Trans>Payment failed</Trans>,
} satisfies Record<NotificationKind, ReactNode>;

/** Headline comes from `kind`; bodies carry a localized message key. */
export function notificationCopy(
  row: Notification,
  i18n: I18n,
): NotificationCopy {
  const encoded = decodeBody(row.body);
  return {
    title: VIEW_TITLE[row.kind],
    subtext: encoded ? notificationBodyText(encoded, i18n) : row.body,
  };
}
