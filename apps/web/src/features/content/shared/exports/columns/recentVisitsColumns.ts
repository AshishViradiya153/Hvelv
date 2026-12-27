import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import { exportLabel } from "../exportColumns";

export const ALL_COLS = [
  "viewId",
  "linkId",
  "viewerLabel",
  "viewerId",
  "viewerEmail",
  "viewerName",
  "isEmailVerified",
  "isInternal",
  "isAgreementAccepted",
  "documentsVisited",
  "downloads",
  "filesUploaded",
  "firstVisited",
  "firstVisitedIso",
  "lastVisited",
  "lastVisitedIso",
  "documentIds",
  "documentIdsCount",
  "uploadedDocumentIds",
] as const;

export type RecentVisitCol = (typeof ALL_COLS)[number];

export const DEFAULT_COLS = [
  "viewerName",
  "viewerEmail",
  "isEmailVerified",
  "documentsVisited",
  "downloads",
  "filesUploaded",
  "lastVisited",
] as const satisfies readonly RecentVisitCol[];

export const COL_LABELS: Record<RecentVisitCol, MessageDescriptor> = {
  viewId: exportLabel.viewId,
  linkId: exportLabel.linkId,
  viewerLabel: msg`Viewer`,
  viewerId: exportLabel.viewerId,
  viewerEmail: exportLabel.viewerEmail,
  viewerName: exportLabel.viewerName,
  isEmailVerified: exportLabel.emailVerified,
  isInternal: exportLabel.isInternal,
  isAgreementAccepted: exportLabel.agreementAccepted,
  documentsVisited: msg`Documents Visited`,
  downloads: msg`Documents Downloaded In This Visit`,
  filesUploaded: exportLabel.filesUploaded,
  firstVisited: msg`First Visited`,
  firstVisitedIso: msg`First Visited (ISO)`,
  lastVisited: msg`Last Visited`,
  lastVisitedIso: msg`Last Visited (ISO)`,
  documentIds: msg`Document IDs`,
  documentIdsCount: msg`Document IDs Count`,
  uploadedDocumentIds: msg`Uploaded Document IDs`,
};
