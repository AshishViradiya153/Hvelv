import "server-only";

import { NOT_MEASURED } from "@/features/analytics";
import {
  exportFilename,
  isoFromDate,
  tabularExport,
  type ExportBuilders,
  type ExportOptions,
} from "@/features/content/server/exports/exportHelpers";
import type { ViewerVisit } from "@/features/content/server/queries/viewers/viewerVisits";
import {
  ALL_COLS,
  type ContactVisitCol,
} from "@/features/content/shared/exports/columns/contactVisitsColumns.ts";
import type { ExportFormat } from "@/features/content/shared/exports/exportColumns.ts";
import type { ExportCell } from "@/features/content/shared/exports/pipeline/serialize.ts";
import { formatDuration } from "@/lib/utils/text/format";

export type ContactMeta = {
  viewerId: string;
  email: string | null;
  name: string | null;
};

function rowValues(visit: ViewerVisit): Record<ContactVisitCol, ExportCell> {
  return {
    contentType: visit.contentType,
    contentId: visit.contentId,
    contentName: visit.contentName,
    viewCount: visit.viewCount,
    uploadCount: visit.uploadCount,
    viewDuration:
      visit.viewDurationTotal === NOT_MEASURED
        ? "N/A"
        : formatDuration(visit.viewDurationTotal),
    viewDurationTotalMs:
      visit.viewDurationTotal === NOT_MEASURED ? "" : visit.viewDurationTotal,
    viewedAt: visit.viewedAt,
    viewedAtIso: isoFromDate(visit.viewedAt),
    downloadedAt: visit.downloadedAt ?? "",
    downloadedAtIso: isoFromDate(visit.downloadedAt),
    documentType: visit.documentType ?? "",
    documentContentType: visit.documentContentType ?? "",
    documentPageCount: visit.documentPageCount ?? "",
  };
}

export function contactVisitsExport(
  visits: ViewerVisit[],
  options?: ExportOptions<ContactVisitCol>,
  contact?: ContactMeta,
): ExportBuilders {
  return tabularExport(visits, ALL_COLS, rowValues, {
    ...options,
    // The JSON envelope says which contact the visits belong to.
    jsonMeta: () => ({
      ...options?.jsonMeta?.(),
      contact: contact ?? null,
    }),
  });
}

export function contactVisitsFilename(
  format: ExportFormat,
  options?: { viewerLabel?: string | undefined },
): string {
  return exportFilename(format, "contact-visits", {
    slug: options?.viewerLabel,
  });
}
