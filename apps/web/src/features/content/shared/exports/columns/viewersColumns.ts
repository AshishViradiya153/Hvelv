import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import { exportLabel } from "../exportColumns";

export const ALL_COLS = [
  "viewId",
  "viewerLabel",
  "viewerId",
  "viewerEmail",
  "viewerName",
  "isEmailVerified",
  "isInternal",
  "isAgreementAccepted",
  "targetName",
  "targetType",
  "visitedAt",
  "visitedAtIso",
] as const;

export type ViewerCol = (typeof ALL_COLS)[number];

export const DEFAULT_COLS = [
  "viewerName",
  "viewerEmail",
  "isEmailVerified",
  "targetName",
  "visitedAt",
] as const satisfies readonly ViewerCol[];

export const COL_LABELS: Record<ViewerCol, MessageDescriptor> = {
  viewId: exportLabel.viewId,
  viewerLabel: msg`Viewer`,
  viewerId: exportLabel.viewerId,
  viewerEmail: exportLabel.viewerEmail,
  viewerName: exportLabel.viewerName,
  isEmailVerified: exportLabel.emailVerified,
  isInternal: exportLabel.isInternal,
  isAgreementAccepted: exportLabel.agreementAccepted,
  targetName: msg`Target`,
  targetType: msg`Target Type`,
  visitedAt: msg`Visited At`,
  visitedAtIso: msg`Visited At (ISO)`,
};
