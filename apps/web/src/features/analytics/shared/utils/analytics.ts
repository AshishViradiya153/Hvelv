import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { z } from "zod";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { getFileCategoryFromMime } from "@/lib/constants/fileTypes";
import { defined } from "@/lib/defined";
import { formatDuration } from "@/lib/utils/text/format";

import type { DocumentTypeFlags } from "./completion";

export {
  completionCount,
  completionPct,
  type DocumentTypeFlags,
} from "./completion";

/** Not-measured is not zero: a duration that was not loaded is not a zero-second watch. */
export const NOT_MEASURED = -1;

const pageMessage = (pageNumber: number) => msg`Page ${pageNumber}`;
const sheetMessage = msg`Sheet`;
const imageMessage = msg`Image`;
const notionMessage = msg`Notion`;
const linkMessage = msg`Link`;
const spreadsheetSheetMessage = (
  spreadsheetTypeLabel: string,
  pageNumber: number,
) => msg`${spreadsheetTypeLabel} #${pageNumber}`;

function localized(descriptor: MessageDescriptor, translate: MsgTr): string {
  return translate(descriptor);
}

export interface CoreMetrics {
  totalViews: number;
  avgCompletionPercentage: number;
  avgDurationMinutes: number;
  avgDurationSeconds?: number | undefined;
  totalViewTimeSeconds: number;
  aggregatedVersions?: number[] | undefined;
  bouncedViews?: number | undefined;
  engagementRate?: number | undefined;
}

export interface BounceInfo {
  bouncedViews: number;
  engagementRate: number | null;
}

/** A zero is a measured zero; only a positive bounce count needs a caveat. */
export function readBounceInfo(
  metrics: Partial<CoreMetrics> | null | undefined,
): BounceInfo | null {
  const bouncedViews = metrics?.bouncedViews;
  if (typeof bouncedViews !== "number" || bouncedViews <= 0) return null;
  const rate = metrics?.engagementRate;
  return {
    bouncedViews,
    engagementRate:
      typeof rate === "number" && Number.isFinite(rate)
        ? Math.round(rate)
        : null,
  };
}

export interface LinkClickMetrics {
  totalClicks: number;
  uniqueVisitors: number;
}

export const linkClickMetricsSchema = z.object({
  totalClicks: z.number(),
  uniqueVisitors: z.number(),
});

export interface PageDuration {
  pageNumber: string;
  sumDuration: number;
  versionNumber?: number | undefined;
}
export interface AvgPageDurationRow {
  pageNumber: string;
  versionNumber: number;
  sumDuration: number;
  viewCount: number;
}
export interface DocVersionAnalytics {
  coreMetrics: CoreMetrics;
  pageDuration: AvgPageDurationRow[];
}
export interface PageDurationPoint {
  [key: string]: string | number | boolean | undefined;
  page: string;
  duration: number;
  _isPlaceholder?: boolean | undefined;
}
export function pageLabelFromTooltip(
  payload: unknown,
  fallback: string,
): string {
  if (payload == null || typeof payload !== "object") return fallback;
  const p = payload as Record<string, unknown>;
  const page = p["page"];
  return typeof page === "string" ? page : fallback;
}
export function toErrorOrNull(value: unknown): Error | null {
  return value instanceof Error ? value : null;
}
/** Rows for one version, or all rows when no version is selected. */
export function forVersion(
  rows: PageDuration[] | undefined | null,
  versionNumber: number | null,
): PageDuration[] {
  if (!rows?.length || versionNumber === null) return rows ?? [];
  // Never fall back to another version: that plots v1 dwell under a v3 title.
  return rows.filter((row) => row.versionNumber === versionNumber);
}

export function mergeAvgPageDurations(
  rows: AvgPageDurationRow[],
): AvgPageDurationRow[] {
  const byPage = new Map<string, AvgPageDurationRow>();
  for (const row of rows) {
    const key = `${row.versionNumber}\0${row.pageNumber}`;
    const existing = byPage.get(key);
    if (existing) {
      existing.sumDuration += row.sumDuration;
      existing.viewCount += row.viewCount;
    } else {
      byPage.set(key, {
        pageNumber: row.pageNumber,
        versionNumber: row.versionNumber,
        sumDuration: row.sumDuration,
        viewCount: row.viewCount,
      });
    }
  }
  return [...byPage.values()];
}

export function apiRowsToPageDuration(
  data: AvgPageDurationRow[],
): PageDuration[] {
  return data.map((item) => ({
    pageNumber: item.pageNumber,
    sumDuration: item.viewCount > 0 ? item.sumDuration / item.viewCount : 0,
    versionNumber: item.versionNumber,
  }));
}
export function toPageDurationPoints(
  pageDuration: PageDuration[] | undefined | null,
  documentPageCount: number | null,
  versionPageCount: number | null,
  options: {
    formatPageLabel?: ((pageNumber: number) => string) | undefined;
    translate: MsgTr;
  },
): PageDurationPoint[] {
  if (!pageDuration || pageDuration.length === 0) {
    return [];
  }
  const maxPage = pageDuration.reduce((max, p) => {
    const pageNumber = parseInt(p.pageNumber) || 0;
    return pageNumber > max ? pageNumber : max;
  }, 0);
  const totalPages = versionPageCount ?? documentPageCount ?? maxPage;
  if (totalPages === 0) {
    return [];
  }
  const viewedPagesMap = new Map<number, number>();
  pageDuration.forEach((p) => {
    const pageNumber = parseInt(p.pageNumber) || 0;
    const duration = Math.round(p.sumDuration / 1000); // sumDuration is in ms
    viewedPagesMap.set(pageNumber, duration);
  });
  const data = Array.from({ length: totalPages }, (_, index) => {
    const pageNumber = index + 1;
    const duration = viewedPagesMap.get(pageNumber) || 0;
    return {
      page:
        options.formatPageLabel?.(pageNumber) ??
        localized(pageMessage(pageNumber), options.translate),
      duration,
    };
  });
  return data;
}
export function getVersionNumber(
  propVersionNumber: number | null | undefined,
  durationData: PageDuration[] | undefined | null,
): number | undefined {
  if (propVersionNumber !== null && propVersionNumber !== undefined) {
    return propVersionNumber;
  }
  if (!durationData || durationData.length === 0) {
    return undefined;
  }
  let best: number | undefined;
  for (const row of durationData) {
    const v = row.versionNumber;
    if (v == null) continue;
    if (best === undefined || v < best) best = v;
  }
  return best;
}
export function parseDurationToSeconds(
  value: number | string | undefined | null,
): number {
  if (value === undefined || value === null) return 0;
  if (typeof value === "number") {
    return Math.round(value);
  }
  const parsed = parseInt(String(value), 10);
  return isNaN(parsed) ? 0 : Math.round(parsed);
}
export const formatDurationSeconds = (seconds: number): string => {
  const roundedSeconds = Math.round(seconds);
  const minutes = Math.floor(roundedSeconds / 60);
  const remainingSeconds = roundedSeconds % 60;
  if (Number.isFinite(roundedSeconds) && roundedSeconds > 0 && minutes < 60) {
    return formatDuration(roundedSeconds * 1000);
  }
  if (roundedSeconds < 60) {
    return `${roundedSeconds}s`;
  }
  return remainingSeconds === 0
    ? `${minutes}m`
    : `${minutes}m ${remainingSeconds}s`;
};

export function extractPageNumber(value: string): string {
  const english = value.match(/Page (\d+)/);
  if (english) return defined(english[1]);
  // Localized labels are "<word> N": take a trailing number only when the
  // prefix carries no digits, so dated sheet names ("Q1 2026") stay intact.
  const trailing = value.match(/^(.*?)(\d+)\s*$/);
  if (!trailing) return value;
  const [, prefix = "", page = ""] = trailing;
  return prefix.trim().length > 0 && !/\d/.test(prefix) ? page : value;
}
const imageTypeLabelFor = (contentType: string, translate: MsgTr): string => {
  if (contentType === "image/jpeg" || contentType === "image/jpg") {
    return "JPEG";
  }
  if (contentType === "image/png") {
    return "PNG";
  }
  if (contentType === "image/vnd.dwg") {
    return "DWG";
  }
  if (contentType === "image/vnd.dxf") {
    return "DXF";
  }
  const parts = contentType.split("/");
  if (parts.length === 2) {
    const type = defined(parts[1]).toUpperCase();
    return type.replace(/^vnd\./, "");
  }
  return localized(imageMessage, translate);
};

export function getImageTypeLabel(
  contentType: string | null | undefined,
  translate: MsgTr,
): string {
  if (!contentType) return localized(imageMessage, translate);
  const normalized = contentType.toLowerCase();
  return imageTypeLabelFor(normalized, translate);
}
const spreadsheetLabelFor = (contentType: string, translate: MsgTr): string => {
  if (contentType === "application/vnd.ms-excel") {
    return "XLS";
  }
  if (
    contentType ===
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  ) {
    return "XLSX";
  }
  if (contentType === "application/vnd.ms-excel.sheet.macroenabled.12") {
    return "XLSM";
  }
  if (contentType === "text/csv") {
    return "CSV";
  }
  if (contentType === "text/tab-separated-values") {
    return "TSV";
  }
  if (contentType === "application/vnd.oasis.opendocument.spreadsheet") {
    return "ODS";
  }
  return localized(sheetMessage, translate);
};

export function getSpreadsheetTypeLabel(
  contentType: string | null | undefined,
  translate: MsgTr,
): string {
  if (!contentType) return localized(sheetMessage, translate);
  const normalized = contentType.toLowerCase();
  return spreadsheetLabelFor(normalized, translate);
}
export function getNotionTypeLabel(translate: MsgTr): string {
  return localized(notionMessage, translate);
}
export function getLinkTypeLabel(translate: MsgTr): string {
  return localized(linkMessage, translate);
}
/** Link documents are click-only, so dwell/completion columns are meaningless. */
export function isLinkDocumentType(
  documentType: string | null | undefined,
): boolean {
  return documentType === "link";
}

/** Download-only visits and link documents never carry dwell/completion. */
export function hasMeasurableTime(visit: {
  isDownloadOnly: boolean;
  documentType?: string | null | undefined;
}): boolean {
  return !visit.isDownloadOnly && !isLinkDocumentType(visit.documentType);
}

export function getDocumentTypeFlags(
  documentType: string | null | undefined,
  contentType: string | null | undefined,
): DocumentTypeFlags {
  const isNotion = documentType === "notion";
  const isLink = documentType === "link";
  const isImage = !!(
    contentType &&
    (getFileCategoryFromMime(contentType) === "image" ||
      getFileCategoryFromMime(contentType) === "cad")
  );
  const isSpreadsheet = !!(
    contentType && getFileCategoryFromMime(contentType) === "sheet"
  );
  const isAudioOrVideo = !!(
    documentType === "audio" ||
    documentType === "video" ||
    contentType?.startsWith("audio/") ||
    contentType?.startsWith("video/")
  );
  return {
    isNotion,
    isLink,
    isImage,
    isSpreadsheet,
    isAudioOrVideo,
  };
}
export function calculateChartTotalPages(
  flags: DocumentTypeFlags,
  sheetNames: string[] | null | undefined,
  versionPageCount: number | null | undefined,
  documentPageCount: number | null | undefined,
  fallbackPageCount: number = 10,
): number {
  if (flags.isSpreadsheet) {
    const hasSheetNames = sheetNames && sheetNames.length > 0;
    if (hasSheetNames) {
      return sheetNames.length;
    }
    return 1;
  }
  if (flags.isNotion || flags.isLink || flags.isImage) {
    return 1;
  }
  return versionPageCount ?? documentPageCount ?? fallbackPageCount;
}
const generatePageLabel = (
  flags: DocumentTypeFlags,
  contentType: string | null | undefined,
  sheetNames: string[] | null | undefined,
  pageNumber: number,
  translate: MsgTr,
): string => {
  const hasSheetNames = sheetNames && sheetNames.length > 0;
  const spreadsheetTypeLabel = contentType
    ? getSpreadsheetTypeLabel(contentType, translate)
    : localized(sheetMessage, translate);
  const imageTypeLabel = contentType
    ? getImageTypeLabel(contentType, translate)
    : localized(imageMessage, translate);
  const notionTypeLabel = getNotionTypeLabel(translate);
  const linkTypeLabel = getLinkTypeLabel(translate);
  if (flags.isSpreadsheet && hasSheetNames) {
    const sheetName = sheetNames[pageNumber - 1];
    return (
      sheetName ||
      localized(
        spreadsheetSheetMessage(spreadsheetTypeLabel, pageNumber),
        translate,
      )
    );
  }
  if (flags.isSpreadsheet && !hasSheetNames) {
    return spreadsheetTypeLabel;
  }
  if (flags.isImage) {
    return imageTypeLabel;
  }
  if (flags.isNotion) {
    return notionTypeLabel;
  }
  if (flags.isLink) {
    return linkTypeLabel;
  }
  return localized(pageMessage(pageNumber), translate);
};

/** Page duration for spreadsheets: sheet names instead of page numbers. */
export function toSpreadsheetDuration(
  pageDuration: PageDuration[] | undefined | null,
  documentPageCount: number | null,
  versionPageCount: number | null,
  contentType: string | null | undefined,
  sheetNames: string[] | null | undefined,
  translate: MsgTr,
): PageDurationPoint[] {
  const viewedPagesMap = new Map<number, number>();
  if (pageDuration && pageDuration.length > 0) {
    pageDuration.forEach((p) => {
      const pageNumber = parseInt(p.pageNumber) || 0;
      const duration = Math.round(p.sumDuration / 1000); // sumDuration is in ms
      viewedPagesMap.set(pageNumber, duration);
    });
  }
  const flags = getDocumentTypeFlags(null, contentType);
  const maxPage = pageDuration
    ? pageDuration.reduce((max, p) => {
        const pageNumber = parseInt(p.pageNumber) || 0;
        return pageNumber > max ? pageNumber : max;
      }, 0)
    : 0;
  const totalItems = calculateChartTotalPages(
    flags,
    sheetNames,
    versionPageCount ?? maxPage,
    documentPageCount ?? maxPage,
    1,
  );
  if (totalItems === 0) {
    return [];
  }
  const data = Array.from({ length: totalItems }, (_, index) => {
    const pageNumber = index + 1;
    const duration = viewedPagesMap.get(pageNumber) || 0;
    const pageLabel = generatePageLabel(
      flags,
      contentType,
      sheetNames,
      pageNumber,
      translate,
    );
    return {
      page: pageLabel,
      duration,
    };
  });
  return data;
}
export function placeholderPagePoints(
  totalPages: number,
  contentType: string | null | undefined,
  sheetNames: string[] | null | undefined,
  documentType: string | null | undefined,
  translate: MsgTr,
): PageDurationPoint[] {
  if (totalPages === 0) {
    return [];
  }
  const baseDuration = 30;
  const flags = getDocumentTypeFlags(documentType, contentType);
  const data = Array.from({ length: totalPages }, (_, index) => {
    const pageNumber = index + 1;
    const progress = index / (totalPages - 1 || 1);
    const pattern = Math.sin(progress * Math.PI);
    const duration = Math.round(baseDuration * pattern);
    const pageLabel = generatePageLabel(
      flags,
      contentType,
      sheetNames,
      pageNumber,
      translate,
    );
    return {
      page: pageLabel,
      duration: Math.max(1, duration),
      _isPlaceholder: true,
    };
  });
  return data;
}
