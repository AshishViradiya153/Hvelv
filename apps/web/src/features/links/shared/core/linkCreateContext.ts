import {
  BULK_LINK_CSV_COLUMNS,
  type BulkLinkCsvColumn,
} from "@hvelv/shared/lib/parseLinkCsv";

import { PAGE_CONVERTIBLE_CATEGORIES } from "@/lib/constants/fileTypes";

function isPageConvertibleDocType(documentType: string): boolean {
  return PAGE_CONVERTIBLE_CATEGORIES.has(documentType);
}

export interface LinkCreateContext {
  isDataroom: boolean;
  isFileRequest: boolean;
  documentType: string | null;
  documentDownloadOnly: boolean;
  isNotion: boolean;
  isLink: boolean;
  isMedia: boolean;
  isVideo: boolean;
  isPageConvertible: boolean;
  isWatermarkFencingExempt: boolean;
  hideAllowDownload: boolean;
  canEnableSearch: boolean;
}

export function getLinkCreateContext(options: {
  documentType?: string | null | undefined;
  documentDownloadOnly?: boolean | undefined;
  isDataroom?: boolean | undefined;
  fileRequestMode?: boolean | undefined;
}): LinkCreateContext {
  const documentType = options.documentType ?? null;
  const isFileRequest = options.fileRequestMode ?? false;
  const isDataroom = isFileRequest ? false : (options.isDataroom ?? false);
  const documentDownloadOnly = options.documentDownloadOnly ?? false;
  const isNotion = documentType === "notion";
  const isLink = documentType === "link";
  const isMedia = documentType === "video" || documentType === "audio";
  const isVideo = documentType === "video";
  const isPageConvertible = documentType
    ? isPageConvertibleDocType(documentType)
    : false;
  const isWatermarkFencingExempt = isNotion || isLink || isMedia;

  return {
    isDataroom,
    isFileRequest,
    documentType,
    documentDownloadOnly,
    isNotion,
    isLink,
    isMedia,
    isVideo,
    isPageConvertible,
    isWatermarkFencingExempt,
    hideAllowDownload:
      isFileRequest ||
      isNotion ||
      isLink ||
      (!isDataroom && documentDownloadOnly),
    canEnableSearch: !isFileRequest && (isPageConvertible || isDataroom),
  };
}

export function resolveEnableSearch(
  value: boolean | null | undefined,
  ctx: Pick<LinkCreateContext, "isFileRequest" | "canEnableSearch">,
): boolean {
  if (ctx.isFileRequest) return false;
  return ctx.canEnableSearch ? (value ?? false) : false;
}

const MEDIA_COLS = new Set<BulkLinkCsvColumn>([
  "pause_when_muted",
  "disable_playback_speed",
  "disable_fast_forward",
]);

const COLLECT_ONLY_COLS = new Set<BulkLinkCsvColumn>([
  "allow_folder_uploads",
  "manage_replace",
  "manage_version",
  "manage_delete",
]);

function getCsvColumns(ctx: LinkCreateContext): BulkLinkCsvColumn[] {
  const excluded = new Set<BulkLinkCsvColumn>();

  if (!ctx.isFileRequest) {
    for (const col of COLLECT_ONLY_COLS) excluded.add(col);
  }
  if (ctx.hideAllowDownload) {
    excluded.add("allow_download");
  }
  if (!ctx.isMedia || ctx.isFileRequest) {
    for (const col of MEDIA_COLS) excluded.add(col);
  }

  return BULK_LINK_CSV_COLUMNS.filter((col) => !excluded.has(col));
}

export function getTemplateSuffix(ctx: LinkCreateContext): string {
  if (ctx.isFileRequest) return "collect";
  if (ctx.isDataroom) return "dataroom";
  if (ctx.isVideo) return "video";
  if (ctx.isMedia) return "audio";
  if (ctx.isNotion) return "notion";
  if (ctx.isLink) return "link";
  if (ctx.documentDownloadOnly) return "download-only";
  return "document";
}

export function isCsvColumnAllowed(
  col: BulkLinkCsvColumn,
  ctx: LinkCreateContext,
): boolean {
  return getCsvColumns(ctx).includes(col);
}

export function csvColumnsForResource(options: {
  documentType?: string | null | undefined;
  documentDownloadOnly?: boolean | undefined;
  isDataroom?: boolean | undefined;
  fileRequestMode?: boolean | undefined;
}): BulkLinkCsvColumn[] {
  return getCsvColumns(getLinkCreateContext(options));
}

export const BOOL_CSV_COLUMNS = new Set<BulkLinkCsvColumn>([
  "allow_download",
  "allow_folder_uploads",
  "manage_replace",
  "manage_version",
  "manage_delete",
  "email_protection",
  "email_authentication",
  "view_notifications",
  "pause_when_muted",
  "disable_playback_speed",
  "disable_fast_forward",
]);
