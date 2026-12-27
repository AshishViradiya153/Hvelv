import { msg } from "@lingui/core/macro";

import type {
  InvitationRecipientStatus,
  InviteCampaignStatus,
} from "@hvelv/db/enums";
import {
  splitAccessByKind,
  uniqAccessItems,
} from "@hvelv/shared/lib/accessList";
import { escapeHtml } from "@hvelv/shared/lib/html";
import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

export { syncInviteAllowList } from "./allowListSync";

export const MSG_MAX_LEN = 2500;

export const TPL_VAR_ORG = "{organizationName}";
export const TPL_VAR_CONTENT = "{contentName}";
export const TPL_VAR_SENDER = "{senderName}";

export const SUBJECT_PLACEHOLDER = `${TPL_VAR_ORG} shared "${TPL_VAR_CONTENT}" with you`;

export type InviteContext = "DOCUMENT" | "DATAROOM" | "FILE_REQUEST";

export type InviteMode = "SINGLE_LINK" | "PER_RECIPIENT_LINK";

export type SendMode = "now" | "draft" | "schedule";

export const MIN_SCHEDULE_LEAD_MS = 5 * 60 * 1000;

export const MAX_SCHEDULE_LEAD_MS = 14 * 24 * 60 * 60 * 1000;

export const SCHEDULED_RUN_TTL = "14d";

export type CampaignTimingStatus = "SENDING" | "DRAFT" | "SCHEDULED";

export type ScheduleErrorCode =
  "schedule_too_soon" | "schedule_too_far" | "schedule_missing";

export class ScheduleWindowError extends Error {
  readonly code: ScheduleErrorCode;

  constructor(code: ScheduleErrorCode) {
    super(code);
    this.name = "ScheduleWindowError";
    this.code = code;
  }
}

export function assertScheduleWindow(scheduledAt: Date): void {
  const at = scheduledAt.getTime();
  const now = Date.now();
  if (at < now + MIN_SCHEDULE_LEAD_MS) {
    throw new ScheduleWindowError("schedule_too_soon");
  }
  if (at > now + MAX_SCHEDULE_LEAD_MS) {
    throw new ScheduleWindowError("schedule_too_far");
  }
}

export function resolveCampaignTiming(
  sendMode: SendMode | undefined,
  scheduledAt: Date | null | undefined,
  options?: { defaultSendMode?: SendMode | undefined },
): { status: CampaignTimingStatus; scheduledAt: Date | null } {
  const mode = sendMode ?? options?.defaultSendMode ?? "now";

  if (mode === "draft") {
    return { status: "DRAFT", scheduledAt: null };
  }

  if (mode === "schedule") {
    if (!scheduledAt) {
      throw new ScheduleWindowError("schedule_missing");
    }
    assertScheduleWindow(scheduledAt);
    return { status: "SCHEDULED", scheduledAt };
  }

  return { status: "SENDING", scheduledAt: null };
}

const BULK_THRESHOLD = 2;

export const PENDING_STATUSES = ["DRAFT", "SCHEDULED"] as const;

export const INACTIVE_STATUSES = ["DRAFT", "SCHEDULED", "CANCELLED"] as const;

export const HISTORY_STATUSES = [
  "SENDING",
  "SENT",
  "PARTIAL_FAILURE",
  "CANCELLED",
] as const;

export const RETRY_STATUSES = ["PARTIAL_FAILURE"] as const;

// First-send claim only: SENDING is not relaunchable, or delivery retriggers and double-sends (second task /
// second deliverAll over still-PENDING rows). Stuck SENDING is recovered by retryCampaign's stale check.
export const LAUNCH_STATUSES = ["DRAFT", "SCHEDULED"] as const;

export function isBulkSend(count: number): boolean {
  return count >= BULK_THRESHOLD;
}

export type LinkTypeFilter = InviteContext | "ALL" | null;

export function toInviteContext(linkType: string): InviteContext {
  if (linkType === "FILE_REQUEST_LINK") return "FILE_REQUEST";
  if (linkType === "DATAROOM_LINK") return "DATAROOM";
  return "DOCUMENT";
}

export function linkTypeLabel(
  value: LinkTypeFilter,
  labels: {
    all: string;
    document: string;
    dataroom: string;
    fileRequest: string;
  },
): string {
  if (!value || value === "ALL") return labels.all;
  if (value === "DOCUMENT") return labels.document;
  if (value === "DATAROOM") return labels.dataroom;
  return labels.fileRequest;
}

export function emailsFromAllowList(allowList: string[]): string[] {
  return splitAccessByKind(allowList).emails;
}

function hasAllowEntries(allowList: string[]): boolean {
  return uniqAccessItems(allowList).length > 0;
}

export function restrictOnlyDefault(allowList: string[]): boolean {
  return !hasAllowEntries(allowList);
}

export function shouldLockParent(
  mode: InviteMode,
  restrictOnly?: boolean,
): boolean {
  return mode === "PER_RECIPIENT_LINK" || restrictOnly === true;
}

export function defaultSubject(
  ctx: InviteContext,
  orgName: string,
  contentName: string,
  tr: MsgTr,
): string {
  if (ctx === "FILE_REQUEST") {
    return tr(
      msg`Action needed: upload documents for "{contentName}" - {orgName}`,
      { contentName, orgName },
    );
  }
  if (ctx === "DATAROOM") {
    return tr(msg`{orgName} invited you to "{contentName}"`, {
      contentName,
      orgName,
    });
  }
  return tr(msg`{orgName} shared "{contentName}" with you`, {
    contentName,
    orgName,
  });
}

function isRevoked(status: InvitationRecipientStatus): boolean {
  return status === "REVOKED";
}

function hasViewed(firstViewedAt: string | Date | null | undefined): boolean {
  return firstViewedAt != null;
}

function isEngaged(status: InvitationRecipientStatus): boolean {
  return status === "VIEWED" || status === "UPLOADED";
}

export function resendUnavailableReason(
  status: InvitationRecipientStatus,
  firstViewedAt: string | Date | null | undefined,
  sentAt: string | Date | null | undefined,
  lastResentAt: string | Date | null | undefined,
  campaignStatus?: InviteCampaignStatus,
  nowMs: number = Date.now(),
): "cooldown" | null {
  if (!canResend(status, firstViewedAt, campaignStatus)) return null;
  // Retry of a never-delivered invite has no prior send to cool down from.
  const last = lastSentAt(sentAt, lastResentAt);
  if (!last) return null;
  if (nowMs - last.getTime() < REMINDER_MIN_INTERVAL_MS) return "cooldown";
  return null;
}

export function canResend(
  status: InvitationRecipientStatus,
  firstViewedAt?: string | Date | null,
  campaignStatus?: InviteCampaignStatus,
): boolean {
  if (isRevoked(status)) return false;
  if (hasViewed(firstViewedAt) || isEngaged(status)) return false;
  // An expired invite can be resent: rotation re-anchors a fresh 30d
  // window (live windows are never extended by resends).
  if (status === "EXPIRED") return true;
  if (status === "PENDING" && campaignStatus === "PARTIAL_FAILURE") return true;
  return false;
}

export function canRevoke(status: InvitationRecipientStatus): boolean {
  return !isRevoked(status);
}

const REMINDABLE_STATUSES = [
  "SENT",
  "CLICKED",
] as const satisfies readonly InvitationRecipientStatus[];

export const REMINDER_MIN_INTERVAL_MS = 30 * 60 * 1000;

export function canRemind(
  status: InvitationRecipientStatus,
  firstViewedAt: string | Date | null | undefined,
  undeliverableAt?: string | Date | null | undefined,
): boolean {
  if (undeliverableAt) return false;
  if (firstViewedAt) return false;
  return (REMINDABLE_STATUSES as readonly InvitationRecipientStatus[]).includes(
    status,
  );
}

export function lastSentAt(
  sentAt: string | Date | null | undefined,
  lastResentAt: string | Date | null | undefined,
): Date | null {
  const candidates = [lastResentAt, sentAt];
  for (const value of candidates) {
    if (!value) continue;
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return null;
}

export function canSendReminder(
  status: InvitationRecipientStatus,
  firstViewedAt: string | Date | null | undefined,
  sentAt: string | Date | null | undefined,
  lastResentAt?: string | Date | null | undefined,
  nowMs: number = Date.now(),
  undeliverableAt?: string | Date | null | undefined,
): boolean {
  if (!canRemind(status, firstViewedAt, undeliverableAt)) return false;
  return (
    reminderUnavailableReason(
      status,
      firstViewedAt,
      sentAt,
      lastResentAt,
      nowMs,
      undeliverableAt,
    ) === null
  );
}

export function reminderUnavailableReason(
  status: InvitationRecipientStatus,
  firstViewedAt: string | Date | null | undefined,
  sentAt: string | Date | null | undefined,
  lastResentAt?: string | Date | null | undefined,
  nowMs: number = Date.now(),
  undeliverableAt?: string | Date | null | undefined,
): "cooldown" | "missing_delivery" | null {
  if (!canRemind(status, firstViewedAt, undeliverableAt)) return null;

  const last = lastSentAt(sentAt, lastResentAt);
  if (!last) return "missing_delivery";
  if (nowMs - last.getTime() < REMINDER_MIN_INTERVAL_MS) return "cooldown";
  return null;
}

const STATUS_FILTER_SET: Record<InvitationRecipientStatus, true> = {
  PENDING: true,
  SENT: true,
  CLICKED: true,
  VIEWED: true,
  UPLOADED: true,
  REVOKED: true,
  EXPIRED: true,
};

export const STATUS_FILTERS = Object.keys(
  STATUS_FILTER_SET,
) as InvitationRecipientStatus[];

export const INACTIVE_RECIPIENT_STATUSES = [
  "REVOKED",
  "EXPIRED",
] as const satisfies readonly InvitationRecipientStatus[];

export function isInactiveStatus(status: InvitationRecipientStatus): boolean {
  return status === "REVOKED" || status === "EXPIRED";
}

function statusVariant(
  status: InvitationRecipientStatus,
): "default" | "secondary" | "destructive" | "outline" {
  if (status === "VIEWED" || status === "UPLOADED") return "default";
  if (isInactiveStatus(status)) return "destructive";
  if (status === "SENT" || status === "CLICKED") return "secondary";
  return "outline";
}

const CAMPAIGN_VARIANTS: Record<
  InviteCampaignStatus,
  "default" | "secondary" | "destructive" | "outline"
> = {
  SENT: "default",
  SCHEDULED: "secondary",
  SENDING: "secondary",
  DRAFT: "outline",
  PARTIAL_FAILURE: "destructive",
  CANCELLED: "destructive",
};

export function campaignVariant(
  status: InviteCampaignStatus,
): "default" | "secondary" | "destructive" | "outline" {
  return CAMPAIGN_VARIANTS[status];
}

export function canRetry(
  status: InviteCampaignStatus,
  pendingCount: number,
  updatedAt?: string | Date | null | undefined,
): boolean {
  return (
    pendingCount > 0 &&
    (status === "PARTIAL_FAILURE" || isStaleSending(status, updatedAt))
  );
}

export function canDeleteCampaign(
  status: InviteCampaignStatus,
  updatedAt?: string | Date | null | undefined,
): boolean {
  return status !== "SENDING" || isStaleSending(status, updatedAt);
}

const STALE_SENDING_MS = 15 * 60 * 1000;

export function isStaleSending(
  status: InviteCampaignStatus,
  updatedAt: string | Date | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (status !== "SENDING" || !updatedAt) return false;
  const at = new Date(updatedAt).getTime();
  if (Number.isNaN(at)) return false;
  return nowMs - at > STALE_SENDING_MS;
}

export function canEditCampaign(status: InviteCampaignStatus): boolean {
  return status === "DRAFT" || status === "SCHEDULED";
}

const DUPLICATE_CAMPAIGN_STATUSES = [
  "SENT",
  "PARTIAL_FAILURE",
  "CANCELLED",
] as const satisfies readonly InviteCampaignStatus[];

export const CAMPAIGN_PREFILL_STATUSES = [
  ...PENDING_STATUSES,
  ...DUPLICATE_CAMPAIGN_STATUSES,
] as const;

export function canDuplicateCampaign(status: InviteCampaignStatus): boolean {
  return (
    DUPLICATE_CAMPAIGN_STATUSES as readonly InviteCampaignStatus[]
  ).includes(status);
}

export function isFailedDelivery(
  status: InvitationRecipientStatus,
  campaignStatus: InviteCampaignStatus,
): boolean {
  return status === "PENDING" && campaignStatus === "PARTIAL_FAILURE";
}

export function recipientStatusVariant(
  status: InvitationRecipientStatus,
  campaignStatus: InviteCampaignStatus,
): "default" | "secondary" | "destructive" | "outline" {
  if (status === "PENDING" && campaignStatus === "SENDING") return "secondary";
  if (isFailedDelivery(status, campaignStatus)) return "destructive";
  return statusVariant(status);
}

export type TemplateVars = {
  organizationName: string;
  contentName: string;
  senderName?: string | undefined;
};

export function applyVarsText(text: string, vars: TemplateVars): string {
  return text
    .replace(/\{organizationName\}/g, vars.organizationName)
    .replace(/\{contentName\}/g, vars.contentName)
    .replace(/\{senderName\}/g, vars.senderName ?? "");
}

export function applyVarsHtml(text: string, vars: TemplateVars): string {
  const escaped: Required<TemplateVars> = {
    organizationName: escapeHtml(vars.organizationName),
    contentName: escapeHtml(vars.contentName),
    senderName: escapeHtml(vars.senderName ?? ""),
  };
  return applyVarsText(text, escaped);
}
