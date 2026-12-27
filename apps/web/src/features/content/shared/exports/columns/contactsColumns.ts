import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import { exportLabel } from "../exportColumns";

export const ALL_COLS = [
  "viewerId",
  "email",
  "lastViewerName",
  "verified",
  "isInternal",
  "isArchived",
  "visitsCount",
  "uploadsCount",
  "lastActivity",
  "lastActivityIso",
  "createdAt",
  "createdAtIso",
  "updatedAt",
  "updatedAtIso",
] as const;

export type ContactCol = (typeof ALL_COLS)[number];

export const DEFAULT_COLS = [
  "lastViewerName",
  "email",
  "verified",
  "visitsCount",
  "uploadsCount",
  "lastActivity",
  "createdAt",
] as const satisfies readonly ContactCol[];

export const COL_LABELS: Record<ContactCol, MessageDescriptor> = {
  viewerId: exportLabel.viewerId,
  email: msg`Email`,
  lastViewerName: msg`Name`,
  verified: msg`Verified`,
  isInternal: exportLabel.isInternal,
  isArchived: msg`Is Archived`,
  visitsCount: msg`Visits`,
  uploadsCount: msg`Uploads`,
  lastActivity: msg`Last Activity`,
  lastActivityIso: msg`Last Activity (ISO)`,
  createdAt: msg`Created At`,
  createdAtIso: msg`Created At (ISO)`,
  updatedAt: msg`Updated At`,
  updatedAtIso: msg`Updated At (ISO)`,
};
