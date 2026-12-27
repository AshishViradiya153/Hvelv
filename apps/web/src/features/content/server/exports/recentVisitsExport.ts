import "server-only";

import type { RecentVisit } from "@/features/analytics/server";
import {
  exportFilename,
  isoFromDate,
  tabularExport,
  type ExportBuilders,
  type ExportOptions,
} from "@/features/content/server/exports/exportHelpers";
import {
  ALL_COLS,
  type RecentVisitCol,
} from "@/features/content/shared/exports/columns/recentVisitsColumns.ts";
import type { ExportFormat } from "@/features/content/shared/exports/exportColumns.ts";
import type { ExportCell } from "@/features/content/shared/exports/pipeline/serialize.ts";

function rowValues(visit: RecentVisit): Record<RecentVisitCol, ExportCell> {
  const label = visit.viewerName || visit.viewerEmail || "";
  return {
    viewId: visit.viewId,
    linkId: visit.linkId ?? "",
    viewerLabel: label,
    viewerId: visit.viewerId ?? "",
    viewerEmail: visit.viewerEmail ?? "",
    viewerName: visit.viewerName ?? "",
    isEmailVerified: Boolean(visit.isEmailVerified),
    isInternal: Boolean(visit.isInternal),
    isAgreementAccepted: Boolean(visit.isAgreementAccepted),
    documentsVisited: visit.documentsVisited,
    downloads: visit.downloads,
    filesUploaded: visit.uploadCount,
    firstVisited: visit.firstVisited,
    firstVisitedIso: isoFromDate(visit.firstVisited),
    lastVisited: visit.lastVisited,
    lastVisitedIso: isoFromDate(visit.lastVisited),
    documentIds: visit.documentIds.join(";"),
    documentIdsCount: visit.documentIds.length,
    uploadedDocumentIds: visit.uploads
      .map((upload) => upload.documentId)
      .join(";"),
  };
}

export function recentVisitsExport(
  visits: RecentVisit[],
  options?: ExportOptions<RecentVisitCol>,
): ExportBuilders {
  return tabularExport(visits, ALL_COLS, rowValues, options);
}

export function recentVisitsFilename(
  format: ExportFormat,
  options?: { dataroomId?: string | undefined },
): string {
  return exportFilename(format, "recent-visits", {
    slug: options?.dataroomId,
  });
}
