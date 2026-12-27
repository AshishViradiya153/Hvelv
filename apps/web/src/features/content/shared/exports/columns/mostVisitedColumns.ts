import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import { exportLabel } from "../exportColumns";

export const ALL_COLS = [
  "documentId",
  "documentName",
  "documentType",
  "documentContentType",
  "views",
  "visitors",
  "downloads",
  "timeSpentAverageMs",
  "timeSpentTotalMs",
  "lastViewed",
  "lastViewedIso",
] as const;

export type MostVisitedCol = (typeof ALL_COLS)[number];

export const DEFAULT_COLS = [
  "documentName",
  "views",
  "visitors",
  "downloads",
  "timeSpentAverageMs",
  "lastViewed",
] as const satisfies readonly MostVisitedCol[];

export const COL_LABELS: Record<MostVisitedCol, MessageDescriptor> = {
  documentId: exportLabel.documentId,
  documentName: exportLabel.documentName,
  documentType: exportLabel.documentType,
  documentContentType: exportLabel.documentContentType,
  views: exportLabel.views,
  visitors: msg`Visitors`,
  downloads: msg`Documents Downloaded (This Document)`,
  timeSpentAverageMs: msg`Time Spent (Avg ms)`,
  timeSpentTotalMs: msg`Time Spent (Total ms)`,
  lastViewed: msg`Last Viewed`,
  lastViewedIso: msg`Last Viewed (ISO)`,
};
