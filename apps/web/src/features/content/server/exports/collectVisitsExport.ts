import "server-only";

import type { CollectVisit } from "@/features/analytics/server";
import {
  exportFilename,
  isoFromDate,
  tabularExport,
  type ExportBuilders,
  type ExportOptions,
} from "@/features/content/server/exports/exportHelpers";
import {
  ALL_COLS,
  type CollectVisitCol,
} from "@/features/content/shared/exports/columns/collectVisitsColumns.ts";
import type { ExportFormat } from "@/features/content/shared/exports/exportColumns.ts";
import type { ExportCell } from "@/features/content/shared/exports/pipeline/serialize.ts";

function rowValues(visit: CollectVisit): Record<CollectVisitCol, ExportCell> {
  return {
    viewId: visit.viewId,
    viewerId: visit.viewerId ?? "",
    viewerEmail: visit.viewerEmail ?? "",
    viewerName: visit.viewerName ?? "",
    isEmailVerified: Boolean(visit.isEmailVerified),
    isInternal: Boolean(visit.isInternal),
    isAgreementAccepted: Boolean(visit.isAgreementAccepted),
    linkId: visit.linkId,
    linkName: visit.linkName ?? "",
    uploadCount: visit.uploadCount,
    openedAt: visit.viewedAt,
    openedAtIso: isoFromDate(visit.viewedAt),
  };
}

export function collectVisitsExport(
  visits: CollectVisit[],
  options?: ExportOptions<CollectVisitCol>,
): ExportBuilders {
  return tabularExport(visits, ALL_COLS, rowValues, options);
}

export function collectVisitsFilename(
  format: ExportFormat,
  options?: { linkId?: string | undefined },
): string {
  return exportFilename(format, "collect-visits", {
    slug: options?.linkId,
  });
}
