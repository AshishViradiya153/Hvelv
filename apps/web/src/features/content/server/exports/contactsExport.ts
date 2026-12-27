import "server-only";

import {
  exportFilename,
  isoFromDate,
  tabularExport,
  type ExportBuilders,
  type ExportOptions,
} from "@/features/content/server/exports/exportHelpers";
import type { Viewer } from "@/features/content/server/queries/viewers";
import {
  ALL_COLS,
  type ContactCol,
} from "@/features/content/shared/exports/columns/contactsColumns.ts";
import type { ExportFormat } from "@/features/content/shared/exports/exportColumns.ts";
import type { ExportCell } from "@/features/content/shared/exports/pipeline/serialize.ts";

function rowValues(viewer: Viewer): Record<ContactCol, ExportCell> {
  return {
    viewerId: viewer.id,
    email: viewer.email,
    lastViewerName: viewer.lastViewerName ?? "",
    verified: Boolean(viewer.verified),
    isInternal: Boolean(viewer.isInternal),
    isArchived: Boolean(viewer.isArchived),
    visitsCount: viewer._count.views,
    uploadsCount: viewer._count.uploads,
    lastActivity: viewer.lastActivity ?? "",
    lastActivityIso: isoFromDate(viewer.lastActivity),
    createdAt: viewer.createdAt,
    createdAtIso: isoFromDate(viewer.createdAt),
    updatedAt: viewer.updatedAt,
    updatedAtIso: isoFromDate(viewer.updatedAt),
  };
}

export function contactsExport(
  viewers: Viewer[],
  opts?: ExportOptions<ContactCol>,
): ExportBuilders {
  return tabularExport(viewers, ALL_COLS, rowValues, opts);
}

export function contactsFilename(
  format: ExportFormat,
  options?: { isArchived?: boolean | undefined },
): string {
  const archive = options?.isArchived ? "archived" : "all";
  return exportFilename(format, `contacts-${archive}`);
}
