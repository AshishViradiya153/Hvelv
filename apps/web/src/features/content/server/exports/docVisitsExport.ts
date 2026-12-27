import "server-only";

import { getDocumentTypeFlags, NOT_MEASURED } from "@/features/analytics";
import type { DocumentVisit } from "@/features/analytics/server";
import {
  exportFilename,
  isoFromDate,
  tabularExport,
  type ExportBuilders,
  type ExportOptions,
} from "@/features/content/server/exports/exportHelpers";
import {
  ALL_COLS,
  type VisitCol,
} from "@/features/content/shared/exports/columns/docVisitsColumns.ts";
import type { ExportFormat } from "@/features/content/shared/exports/exportColumns.ts";
import type { ExportCell } from "@/features/content/shared/exports/pipeline/serialize.ts";
import { formatDuration } from "@/lib/utils/text/format";

function viewDuration(visit: DocumentVisit): string {
  if (visit.isDownloadOnly) return "N/A";
  if (visit.viewDurationTotal === NOT_MEASURED) return "N/A";
  return formatDuration(visit.viewDurationTotal);
}

function viewSource(visit: DocumentVisit): "dataroom" | "document_link" {
  return visit.dataRoomId ? "dataroom" : "document_link";
}

function downloadFrom(visit: DocumentVisit): string {
  if (!visit.downloadedAt) return "";
  return visit.dataRoomId ? "Dataroom" : "Document Link";
}

function completion(visit: DocumentVisit): string {
  if (visit.isDownloadOnly || visit.viewCompletionPercentage === NOT_MEASURED) {
    return "N/A";
  }
  return `${visit.viewCompletionPercentage}%`;
}

function sheets(visit: DocumentVisit): string {
  return visit.sheetNames?.length ? visit.sheetNames.join("; ") : "";
}

function mediaRuntime(visit: DocumentVisit): string {
  if (visit.documentLength == null) return "";
  const av = getDocumentTypeFlags(
    visit.documentType,
    visit.documentContentType,
  ).isAudioOrVideo;
  if (!av) return "";
  return formatDuration(visit.documentLength * 1000);
}

function toCell(value: unknown): ExportCell {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Date) return isoFromDate(value);
  try {
    return JSON.stringify(value);
  } catch {
    return "";
  }
}

function optionalCell(value: number | null | undefined): number | "" {
  return value ?? "";
}

function dateCell(date: Date | null | undefined): Date | "" {
  return date ?? "";
}

function rowValues(visit: DocumentVisit): Record<VisitCol, ExportCell> {
  return {
    viewId: visit.viewId,
    linkId: visit.linkId,
    documentId: visit.documentId,
    documentName: visit.name,
    viewSource: viewSource(visit),
    dataRoomId: visit.dataRoomId ?? "",
    dataroomGroupId: visit.dataroomGroupId ?? "",
    viewerId: visit.viewerId ?? "",
    viewedAt: dateCell(visit.viewedAt),
    viewedAtIso: isoFromDate(visit.viewedAt),
    viewerName: visit.viewerName ?? "",
    viewerEmail: visit.viewerEmail ?? "",
    isEmailVerified: toCell(visit.isEmailVerified),
    isInternal: toCell(visit.isInternal),
    viewDuration: viewDuration(visit),
    viewDurationTotalMs:
      visit.isDownloadOnly || visit.viewDurationTotal === NOT_MEASURED
        ? ""
        : visit.viewDurationTotal,
    viewCompletionPercentage:
      visit.isDownloadOnly || visit.viewCompletionPercentage === NOT_MEASURED
        ? ""
        : visit.viewCompletionPercentage,
    completionDisplay: completion(visit),
    isDownloadOnly: toCell(visit.isDownloadOnly),
    downloadedAt: dateCell(visit.downloadedAt),
    downloadedAtIso: isoFromDate(visit.downloadedAt),
    downloadContext: downloadFrom(visit),
    documentType: visit.documentType ?? "",
    documentContentType: visit.documentContentType ?? "",
    documentPageCount: optionalCell(visit.documentPageCount),
    versionNumber: optionalCell(visit.versionNumber),
    versionPageCount: optionalCell(visit.versionPageCount),
    sheetNames: sheets(visit),
    documentLengthSeconds: optionalCell(visit.documentLength),
    mediaRuntimeDisplay: mediaRuntime(visit),
    isAgreementAccepted: toCell(visit.isAgreementAccepted),
    agreementAcceptanceId: visit.agreementAcceptanceId ?? "",
    agreementAcceptedAt: dateCell(visit.agreementAcceptedAt),
    agreementAcceptedAtIso: isoFromDate(visit.agreementAcceptedAt),
    hasCustomFieldResponse: toCell(visit.hasCustomFieldResponse),
    customFieldResponseId: visit.customFieldResponseId ?? "",
    customFieldSubmittedAt: dateCell(visit.customFieldSubmittedAt),
    customFieldSubmittedAtIso: isoFromDate(visit.customFieldSubmittedAt),
    customFieldDataJson: toCell(visit.customFieldData),
  };
}

export function visitsExport(
  visits: DocumentVisit[],
  options?: ExportOptions<VisitCol>,
): ExportBuilders {
  return tabularExport(visits, ALL_COLS, rowValues, options);
}

export function visitsFilename(
  format: ExportFormat,
  options?: { documentName?: string | null | undefined },
): string {
  return exportFilename(format, "document-visits", {
    slug: options?.documentName?.trim(),
  });
}
