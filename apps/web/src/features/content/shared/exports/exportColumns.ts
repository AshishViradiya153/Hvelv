import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import type { ExportFormat } from "@hvelv/shared/lib/exportFormat";

export type { ExportFormat } from "@hvelv/shared/lib/exportFormat";

export type ColMode = "default" | "all" | "custom";

/** Row cap per export file (view export caps at 20k). */
export const EXPORT_MAX_ROWS = 20_000;

export const EXPORT_PAGE_SIZE = 100;

export function capExportRows<T>(
  rows: readonly T[],
  limit: number = EXPORT_MAX_ROWS,
): { items: T[]; truncated: boolean } {
  const max = Math.max(0, Math.floor(limit));
  if (rows.length <= max) {
    return { items: [...rows], truncated: false };
  }
  return { items: rows.slice(0, max), truncated: true };
}

export const NO_EXPORT_DATA_MESSAGE = msg`No data to export`;

/** One descriptor per label shared by several export surfaces, so the same
 *  concept is translated once and reads identically in every export. */
export const exportLabel = {
  viewId: msg`View ID`,
  viewerId: msg`Viewer ID`,
  viewerEmail: msg`Viewer Email`,
  viewerName: msg`Viewer Name`,
  emailVerified: msg`Email Verified`,
  isInternal: msg`Is Internal`,
  agreementAccepted: msg`Agreement accepted`,
  linkId: msg`Link ID`,
  documentId: msg`Document ID`,
  documentName: msg`Document Name`,
  documentType: msg`Document Type`,
  documentContentType: msg`Document Content Type`,
  documentPageCount: msg`Document Page Count`,
  viewedAt: msg`Viewed At`,
  viewedAtIso: msg`Viewed At (ISO)`,
  views: msg`Views`,
  filesUploaded: msg`Files Uploaded`,
} as const;

export function colsForMode<T extends string>(
  mode: ColMode,
  all: readonly T[],
  defaults: readonly T[],
  custom: readonly T[],
): T[] {
  if (mode === "default") return [...defaults];
  if (mode === "all") return [...all];
  const selected = new Set(custom);
  return all.filter((col) => selected.has(col));
}

/** One definition so dialog and toolbar call the same file the same name. */
export const exportFormatMessages = {
  xlsx: msg`Excel (.xlsx)`,
  csv: msg`CSV (.csv)`,
  json: msg`JSON (.json)`,
} satisfies Record<ExportFormat, MessageDescriptor>;

export function parseCols<T extends string>(
  raw: string | null | undefined,
  all: readonly T[],
): T[] | null {
  if (raw == null || raw.trim() === "") return null;
  const allowed = new Set<string>(all);
  const seen = new Set<T>();
  const ordered: T[] = [];
  for (const part of raw.split(",")) {
    const key = part.trim();
    if (!allowed.has(key) || seen.has(key as T)) continue;
    seen.add(key as T);
    ordered.push(key as T);
  }
  return ordered.length > 0 ? ordered : null;
}
