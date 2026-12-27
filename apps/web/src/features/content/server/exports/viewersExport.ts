/* @license Enterprise */

import "server-only";

import type { AuditViewer } from "@/features/analytics/server";
import {
  exportFilename,
  isoFromDateString,
  tabularExport,
  type ExportBuilders,
  type ExportOptions,
} from "@/features/content/server/exports/exportHelpers";
import {
  ALL_COLS,
  type ViewerCol,
} from "@/features/content/shared/exports/columns/viewersColumns.ts";
import type { ExportFormat } from "@/features/content/shared/exports/exportColumns.ts";
import type { ExportCell } from "@/features/content/shared/exports/pipeline/serialize.ts";

function rowValues(viewer: AuditViewer): Record<ViewerCol, ExportCell> {
  const label = viewer.viewerName || viewer.viewerEmail || "";
  const visitedAtDate = new Date(viewer.visitedAt);

  return {
    viewId: viewer.viewId,
    viewerLabel: label,
    viewerId: viewer.viewerId ?? "",
    viewerEmail: viewer.viewerEmail ?? "",
    viewerName: viewer.viewerName ?? "",
    isEmailVerified: Boolean(viewer.isEmailVerified),
    isInternal: Boolean(viewer.isInternal),
    isAgreementAccepted: Boolean(viewer.isAgreementAccepted),
    targetName: viewer.targetName ?? "",
    targetType: viewer.targetType ?? "",
    visitedAt: Number.isFinite(visitedAtDate.getTime()) ? visitedAtDate : "",
    visitedAtIso: isoFromDateString(viewer.visitedAt),
  };
}

export function viewersExport(
  viewers: AuditViewer[],
  options?: ExportOptions<ViewerCol>,
): ExportBuilders {
  return tabularExport(viewers, ALL_COLS, rowValues, options);
}

export function viewersFilename(
  format: ExportFormat,
  options?: { dataroomId?: string | undefined },
): string {
  return exportFilename(format, "viewers", {
    slug: options?.dataroomId,
  });
}
