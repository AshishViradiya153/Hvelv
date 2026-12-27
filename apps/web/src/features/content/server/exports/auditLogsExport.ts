/* @license Enterprise */

import "server-only";

import { displayRoomSessionAction } from "@/features/analytics";
import type { AuditLogEntry } from "@/features/analytics/server";
import {
  exportFilename,
  isoFromDateString,
  tabularExport,
  type ExportBuilders,
  type ExportOptions,
} from "@/features/content/server/exports/exportHelpers";
import {
  ALL_COLS,
  type AuditLogCol,
} from "@/features/content/shared/exports/columns/auditLogColumns.ts";
import type { ExportFormat } from "@/features/content/shared/exports/exportColumns.ts";
import type { ExportCell } from "@/features/content/shared/exports/pipeline/serialize.ts";

function metaStringValue(entry: AuditLogEntry, key: string): string {
  const value = entry.metadata?.[key];
  return typeof value === "string" ? value : "";
}

function rowValues(entry: AuditLogEntry): Record<AuditLogCol, ExportCell> {
  const timestampDate = new Date(entry.timestamp);
  const target =
    entry.targets?.find((t) => t.type !== "dataroom") ?? entry.targets?.[0];
  const targetNameRaw = target?.metadata?.["name"];
  const targetName =
    (typeof targetNameRaw === "string" ? targetNameRaw.trim() : "") ||
    (target ? target.id.slice(0, 8) : "");

  return {
    timestamp: Number.isFinite(timestampDate.getTime()) ? timestampDate : "",
    timestampIso: isoFromDateString(entry.timestamp),
    action: displayRoomSessionAction(
      entry.action,
      metaStringValue(entry, "source") || undefined,
    ),
    actorType: entry.actorType,
    actorName: entry.actorName,
    actorId: entry.actorId,
    // Same derivation as the audit table (viewerFromAuditMeta): metadata
    // first, then the actor name when it is an address.
    actorEmail:
      metaStringValue(entry, "actorEmail") ||
      metaStringValue(entry, "email") ||
      metaStringValue(entry, "viewerEmail") ||
      (entry.actorName.includes("@") ? entry.actorName.trim() : ""),
    targetType: target?.type ?? "",
    targetId: target?.id ?? "",
    targetName,
    viewId: entry.viewId ?? "",
    isEmailVerified: Boolean(entry.isEmailVerified),
    isAgreementAccepted: Boolean(entry.isAgreementAccepted),
  };
}

export function auditLogsExport(
  entries: AuditLogEntry[],
  options?: ExportOptions<AuditLogCol>,
): ExportBuilders {
  return tabularExport(entries, ALL_COLS, rowValues, options);
}

export function auditLogsFilename(
  format: ExportFormat,
  options?: { dataroomId?: string | undefined },
): string {
  return exportFilename(format, "audit-log", {
    slug: options?.dataroomId,
  });
}
