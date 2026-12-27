import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import { exportLabel } from "../exportColumns";

export const ALL_COLS = [
  "contentType",
  "contentId",
  "contentName",
  "viewCount",
  "uploadCount",
  "viewDuration",
  "viewDurationTotalMs",
  "viewedAt",
  "viewedAtIso",
  "downloadedAt",
  "downloadedAtIso",
  "documentType",
  "documentContentType",
  "documentPageCount",
] as const;

export type ContactVisitCol = (typeof ALL_COLS)[number];

export const DEFAULT_COLS = [
  "contentName",
  "contentType",
  "viewCount",
  "uploadCount",
  "viewDuration",
  "viewedAt",
  "downloadedAt",
] as const satisfies readonly ContactVisitCol[];

export const COL_LABELS: Record<ContactVisitCol, MessageDescriptor> = {
  contentType: msg`Content Type`,
  contentId: msg`Content ID`,
  contentName: msg`Content Name`,
  viewCount: exportLabel.views,
  uploadCount: exportLabel.filesUploaded,
  viewDuration: msg`View Duration`,
  viewDurationTotalMs: msg`View Duration (Total ms)`,
  viewedAt: exportLabel.viewedAt,
  viewedAtIso: exportLabel.viewedAtIso,
  downloadedAt: msg`Last Downloaded`,
  downloadedAtIso: msg`Last Downloaded (ISO)`,
  documentType: exportLabel.documentType,
  documentContentType: exportLabel.documentContentType,
  documentPageCount: exportLabel.documentPageCount,
};
