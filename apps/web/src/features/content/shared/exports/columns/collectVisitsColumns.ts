import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import { exportLabel } from "../exportColumns";

export const ALL_COLS = [
  "viewId",
  "viewerId",
  "viewerEmail",
  "viewerName",
  "isEmailVerified",
  "isInternal",
  "isAgreementAccepted",
  "linkId",
  "linkName",
  "uploadCount",
  "openedAt",
  "openedAtIso",
] as const;

export type CollectVisitCol = (typeof ALL_COLS)[number];

export const DEFAULT_COLS = [
  "viewerName",
  "viewerEmail",
  "isEmailVerified",
  "linkName",
  "uploadCount",
  "openedAt",
] as const satisfies readonly CollectVisitCol[];

export const COL_LABELS: Record<CollectVisitCol, MessageDescriptor> = {
  viewId: exportLabel.viewId,
  viewerId: exportLabel.viewerId,
  viewerEmail: exportLabel.viewerEmail,
  viewerName: exportLabel.viewerName,
  isEmailVerified: exportLabel.emailVerified,
  isInternal: exportLabel.isInternal,
  isAgreementAccepted: exportLabel.agreementAccepted,
  linkId: msg`Collect Link ID`,
  linkName: msg`Collect Link Name`,
  uploadCount: exportLabel.filesUploaded,
  openedAt: msg`Opened At`,
  openedAtIso: msg`Opened At (ISO)`,
};
