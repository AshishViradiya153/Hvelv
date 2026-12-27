import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import { exportLabel } from "../exportColumns";

export const ALL_COLS = [
  "timestamp",
  "timestampIso",
  "action",
  "actorType",
  "actorName",
  "actorId",
  "actorEmail",
  "targetType",
  "targetId",
  "targetName",
  "viewId",
  "isEmailVerified",
  "isAgreementAccepted",
] as const;

export type AuditLogCol = (typeof ALL_COLS)[number];

export const DEFAULT_COLS = [
  "timestamp",
  "action",
  "actorType",
  "actorName",
  "targetType",
  "targetName",
  "isEmailVerified",
] as const satisfies readonly AuditLogCol[];

export const COL_LABELS: Record<AuditLogCol, MessageDescriptor> = {
  timestamp: msg`Timestamp`,
  timestampIso: msg`Timestamp (ISO)`,
  action: msg`Action`,
  actorType: msg`Actor Type`,
  actorName: msg`Actor`,
  actorId: msg`Actor ID`,
  actorEmail: msg`Actor Email`,
  targetType: msg`Target Type`,
  targetId: msg`Target ID`,
  targetName: msg`Target`,
  viewId: msg`View ID`,
  isEmailVerified: exportLabel.emailVerified,
  isAgreementAccepted: exportLabel.agreementAccepted,
};
