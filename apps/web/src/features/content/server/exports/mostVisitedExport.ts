import "server-only";

import type { MostVisitedDocument } from "@/features/analytics/server";
import {
  exportFilename,
  isoFromDate,
  tabularExport,
  type ExportBuilders,
  type ExportOptions,
} from "@/features/content/server/exports/exportHelpers";
import {
  ALL_COLS,
  type MostVisitedCol,
} from "@/features/content/shared/exports/columns/mostVisitedColumns.ts";
import type { ExportFormat } from "@/features/content/shared/exports/exportColumns.ts";
import type { ExportCell } from "@/features/content/shared/exports/pipeline/serialize.ts";

function rowValues(
  document: MostVisitedDocument,
): Record<MostVisitedCol, ExportCell> {
  return {
    documentId: document.documentId,
    documentName: document.documentName,
    documentType: document.documentType ?? "",
    documentContentType: document.documentContentType ?? "",
    views: document.views,
    visitors: document.visitors,
    downloads: document.downloads,
    timeSpentAverageMs: document.timeSpentAverageMs,
    timeSpentTotalMs: document.timeSpentTotalMs,
    lastViewed: document.lastViewed ?? "",
    lastViewedIso: isoFromDate(document.lastViewed),
  };
}

export function mostVisitedExport(
  documents: MostVisitedDocument[],
  options?: ExportOptions<MostVisitedCol>,
): ExportBuilders {
  return tabularExport(documents, ALL_COLS, rowValues, options);
}

export function mostVisitedFilename(
  format: ExportFormat,
  options?: { dataroomId?: string | undefined },
): string {
  return exportFilename(format, "most-visited-documents", {
    slug: options?.dataroomId,
  });
}
