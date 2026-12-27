import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import type { ViewerManagePerm } from "@hvelv/db/enums";
import { parseCsvBool } from "@hvelv/shared/lib/csvBool";
import type {
  BulkLinkCsvColumn,
  BulkLinkCsvRow,
} from "@hvelv/shared/lib/parseLinkCsv";

import type { LinkPresetDetails } from "@/features/content/server";
import {
  getLinkCreateContext,
  type LinkCreateContext,
} from "@/features/links/shared/core/linkCreateContext.ts";
import type { LinkWriteFields } from "@/features/links/shared/linkWriteFields";
import {
  managePermsFromCells,
  resolveEmailAccess,
  syncEmailAccessCells,
  syncManageCells,
} from "@/features/links/shared/status/emailAccessCoupling.ts";
import {
  WATERMARK_FONT_FAMILIES,
  type WatermarkImageConfig,
} from "@/features/links/shared/utils/linkUtils.ts";
import { resolveManageEmail } from "@/features/sharing";
import { dayBoundsUtc, isCalendarDay } from "@/lib/localization/calendarDay";

type RowStatus = "valid" | "error" | "empty";

export interface DraftRow {
  id: string;
  sourceRowNumber: number;
  cells: BulkLinkCsvRow;
  validation: {
    status: RowStatus;
    fieldErrors: Partial<Record<BulkLinkCsvColumn, string>>;
  };
}

export interface RowInput {
  rowIndex: number;
  name?: string | undefined;
  allowList?: string | undefined;
  denyList?: string | undefined;
  expiresAt?: string | undefined;
  password?: string | undefined;
  allowDownload?: boolean | undefined;
  emailProtected?: boolean | undefined;
  emailAuthenticated?: boolean | undefined;
  enableNotification?: boolean | undefined;
  pauseWhenMuted?: boolean | undefined;
  disablePlaybackSpeedChange?: boolean | undefined;
  disableFastForward?: boolean | undefined;
  viewerFolderUploadEnabled?: boolean | undefined;
  viewerManagePermissions?: ViewerManagePerm[] | undefined;
  key?: string | undefined;
}

export type BulkStep = "defaults" | "upload" | "review" | "results";

export function nextSourceRowNumber(rows: Array<{ sourceRowNumber: number }>) {
  return rows.reduce((max, row) => Math.max(max, row.sourceRowNumber), -1) + 1;
}

export interface CreatedLink {
  rowIndex: number;
  id: string;
  name: string;
  url: string;
  recipient: string;
}

export interface FailedRow {
  rowIndex: number;
  error: string;
  /** The source row, so the results CSV can list failures too. */
  name: string;
  recipient: string;
}

/** Calendar day → exclusive next midnight in `timeZone` (valid through that day); full ISO strings pass through. */
export function normalizeExpiresAt(
  value: string | undefined,
  timeZone = "UTC",
): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  if (isCalendarDay(trimmed)) {
    const { endExclusive } = dayBoundsUtc(trimmed, timeZone);
    return endExclusive.toISOString();
  }
  const date = new Date(trimmed);
  if (!Number.isNaN(date.getTime())) return date.toISOString();
  return trimmed;
}

export function isValidExpiresAt(value: string, timeZone = "UTC"): boolean {
  const normalized = normalizeExpiresAt(value, timeZone);
  if (!normalized) return false;
  return !Number.isNaN(new Date(normalized).getTime());
}

export function applyCellUpdate(
  cells: BulkLinkCsvRow,
  column: BulkLinkCsvColumn,
  value: string,
  options?: {
    fileRequestMode?: boolean | undefined;
    lockUploaderEmail?: boolean | undefined;
  },
): BulkLinkCsvRow {
  return syncEmailAccessCells(
    syncManageCells({ ...cells, [column]: value }, column),
    column,
    options,
  );
}

export function defaultLinkPreset(
  options: {
    documentDownloadOnly?: boolean | undefined;
  },
  translate: (descriptor: MessageDescriptor) => string,
): LinkPresetDetails {
  return {
    id: "",
    name: translate(msg`Default link settings`),
    emailProtected: true,
    emailAuthenticated: false,
    allowDownload: options.documentDownloadOnly ?? false,
    enableNotification: false,
    enablePassword: false,
    enableScreenshotProtection: false,
    enableScreenFencing: false,
    enableSearch: false,
    expiresAt: null,
    enableAllowList: false,
    allowList: [],
    enableDenyList: false,
    denyList: [],
    enableCustomMetaTag: false,
    metaTitle: null,
    metaDescription: null,
    metaImage: null,
    metaFavicon: null,
    tagIds: [],
    enableAgreement: false,
    agreementId: null,
    enableIndexFile: false,
    viewerUploadEnabled: false,
    enableWatermark: false,
    watermarkConfigId: null,
    watermarkConfig: null,
    enableCustomFields: false,
    customFields: null,
    pauseWhenMuted: false,
    disablePlaybackSpeedChange: false,
    disableFastForward: false,
    brandKitId: null,
    isDefault: false,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
}

export function getBoolColumnDefaults(
  preset: LinkPresetDetails,
  options?: {
    documentType?: string | null | undefined;
    documentDownloadOnly?: boolean | undefined;
    isDataroom?: boolean | undefined;
    fileRequestMode?: boolean | undefined;
  },
): Partial<Record<BulkLinkCsvColumn, boolean>> {
  const ctx = getLinkCreateContext({
    documentType: options?.documentType,
    documentDownloadOnly: options?.documentDownloadOnly,
    isDataroom: options?.isDataroom,
    fileRequestMode: options?.fileRequestMode,
  });

  const allowDownload =
    options?.documentDownloadOnly && !ctx.isDataroom
      ? true
      : (preset.allowDownload ?? false);

  const isCollect = Boolean(options?.fileRequestMode);
  // Dataroom bulk with upload-on preset must match core email lock.
  const lockUploaderEmail =
    isCollect || Boolean(options?.isDataroom && preset.viewerUploadEnabled);

  return {
    email_protection: lockUploaderEmail
      ? true
      : (preset.emailProtected ?? true),
    email_authentication: lockUploaderEmail
      ? true
      : (preset.emailAuthenticated ?? false),
    view_notifications: preset.enableNotification ?? false,
    allow_folder_uploads: false,
    manage_replace: false,
    manage_version: false,
    manage_delete: false,
    allow_download: allowDownload,
    pause_when_muted: preset.pauseWhenMuted ?? false,
    disable_playback_speed: preset.disablePlaybackSpeedChange ?? false,
    disable_fast_forward: preset.disableFastForward ?? false,
  };
}

export function rowFromCsv(
  row: BulkLinkCsvRow,
  sourceRowNumber: number,
  timeZone = "UTC",
): RowInput {
  return {
    rowIndex: sourceRowNumber,
    name: row.name.trim() || undefined,
    allowList: row.allow_list.trim() || undefined,
    denyList: row.deny_list.trim() || undefined,
    expiresAt: normalizeExpiresAt(row.expires_at, timeZone),
    password: row.password.trim() || undefined,
    allowDownload: parseCsvBool(row.allow_download),
    emailProtected: parseCsvBool(row.email_protection),
    emailAuthenticated: parseCsvBool(row.email_authentication),
    enableNotification: parseCsvBool(row.view_notifications),
    pauseWhenMuted: parseCsvBool(row.pause_when_muted),
    disablePlaybackSpeedChange: parseCsvBool(row.disable_playback_speed),
    disableFastForward: parseCsvBool(row.disable_fast_forward),
    viewerFolderUploadEnabled: parseCsvBool(row.allow_folder_uploads),
    viewerManagePermissions: managePermsFromCells(row),
    key: row.custom_slug.trim() || undefined,
  };
}

export interface MergedLinkOptions extends Omit<
  LinkWriteFields,
  "watermarkImage"
> {
  name?: string | undefined;
  description?: string | null | undefined;
  documentId?: string | undefined;
  dataRoomId?: string | undefined;
  groupId?: string | undefined;
  enableEmbed?: boolean | undefined;
  watermarkImage?: WatermarkImageConfig | undefined;
  audienceType?: "GENERAL" | "GROUP" | "TEAM" | undefined;
  domainId?: string | undefined;
  key?: string | undefined;
  linkType?:
    | "DOCUMENT_LINK"
    | "DATAROOM_LINK"
    | "DOCUMENT_PERSONAL_LINK"
    | "FILE_REQUEST_LINK"
    | undefined;
  viewerUploadEnabled?: boolean | undefined;
  viewerUploadRoomFolderId?: string | null | undefined;
  fileRequestNodeId?: string | null | undefined;
  fileRequestDataRoomId?: string | null | undefined;
  fileRequestDataRoomNodeId?: string | null | undefined;
  viewerFolderUploadEnabled?: boolean | undefined;
  viewerManagePermissions?: ViewerManagePerm[] | undefined;
}
function allowListFromPreset(preset: LinkPresetDetails): string {
  if (!preset.enableAllowList || !preset.allowList.length) return "";
  return preset.allowList.join(", ");
}

function denyListFromPreset(preset: LinkPresetDetails): string {
  if (!preset.enableDenyList || !preset.denyList.length) return "";
  return preset.denyList.join(", ");
}

export function mergeRow(
  preset: LinkPresetDetails,
  row: RowInput,
  context: {
    documentId?: string | undefined;
    dataRoomId?: string | undefined;
    groupId?: string | undefined;
    documentDownloadOnly?: boolean | undefined;
  },
): MergedLinkOptions {
  const rowAllowList = row.allowList?.trim();
  const rowDenyList = row.denyList?.trim();
  const enableAllowList = Boolean(
    rowAllowList || (preset.enableAllowList && preset.allowList.length),
  );
  const enableDenyList = Boolean(
    rowDenyList || (preset.enableDenyList && preset.denyList.length),
  );

  const allowList = rowAllowList ?? allowListFromPreset(preset);
  const denyList = rowDenyList ?? denyListFromPreset(preset);

  const groupId = context.groupId ?? undefined;

  // DOCUMENT vs DOCUMENT_PERSONAL_LINK derives from placements in core.
  const linkType: MergedLinkOptions["linkType"] = context.dataRoomId
    ? "DATAROOM_LINK"
    : undefined;

  const enablePassword = row.password ? true : (preset.enablePassword ?? false);

  const allowDownload = context.dataRoomId
    ? (row.allowDownload ?? preset.allowDownload ?? false)
    : context.documentDownloadOnly
      ? true
      : (row.allowDownload ?? preset.allowDownload ?? false);

  const emailAccess = resolveEmailAccess(row, preset);

  return {
    name: row.name,
    documentId: context.documentId,
    dataRoomId: context.dataRoomId,
    groupId,
    emailProtected: groupId ? true : emailAccess.emailProtected,
    emailAuthenticated: groupId ? true : emailAccess.emailAuthenticated,
    allowDownload,
    enableNotification: emailAccess.enableNotification,
    enablePassword,
    password: row.password ?? undefined,
    enableScreenshotProtection: preset.enableScreenshotProtection ?? false,
    enableScreenFencing: preset.enableScreenFencing ?? false,
    enableSearch: preset.enableSearch ?? false,
    expiresAt: row.expiresAt ?? preset.expiresAt?.toISOString(),
    enableAllowList,
    allowList,
    enableDenyList,
    denyList,
    enableCustomMetaTag: preset.enableCustomMetaTag ?? false,
    metaTitle: preset.metaTitle ?? undefined,
    metaDescription: preset.metaDescription ?? undefined,
    metaImage: preset.metaImage ?? undefined,
    metaFavicon: preset.metaFavicon ?? undefined,
    enableAgreement: preset.enableAgreement ?? false,
    agreementId: preset.agreementId ?? undefined,
    enableIndexFile: preset.enableIndexFile ?? false,
    enableWatermark: preset.enableWatermark ?? false,
    watermarkConfigId: preset.watermarkConfigId ?? undefined,
    watermarkText: preset.watermarkConfig?.text ?? undefined,
    watermarkImage: preset.watermarkConfig?.image ?? undefined,
    watermarkIsTiled: preset.watermarkConfig?.isTiled ?? false,
    watermarkPosition: preset.watermarkConfig?.position ?? "center",
    watermarkRotation: preset.watermarkConfig?.rotation ?? 45,
    watermarkColor: preset.watermarkConfig?.color ?? "#000000",
    watermarkFontSize: preset.watermarkConfig?.fontSize ?? 12,
    watermarkOpacity: preset.watermarkConfig?.opacity ?? 0.5,
    watermarkFontFamily: (
      WATERMARK_FONT_FAMILIES as readonly string[]
    ).includes(preset.watermarkConfig?.fontFamily ?? "")
      ? (preset.watermarkConfig
          ?.fontFamily as (typeof WATERMARK_FONT_FAMILIES)[number])
      : undefined,
    watermarkApplyOn: preset.watermarkConfig?.applyOn ?? undefined,
    enableCustomFields: preset.enableCustomFields ?? false,
    customFields: preset.customFields ?? undefined,
    tagIds: preset.tagIds.length > 0 ? [...preset.tagIds] : undefined,
    audienceType: groupId ? "GROUP" : "GENERAL",
    key: row.key,
    pauseWhenMuted: row.pauseWhenMuted ?? preset.pauseWhenMuted ?? false,
    disablePlaybackSpeedChange:
      row.disablePlaybackSpeedChange ??
      preset.disablePlaybackSpeedChange ??
      false,
    disableFastForward:
      row.disableFastForward ?? preset.disableFastForward ?? false,
    brandKitId: preset.brandKitId ?? null,
    linkType,
    ...(context.dataRoomId
      ? {
          viewerUploadEnabled: preset.viewerUploadEnabled ?? false,
          viewerUploadRoomFolderId: null,
        }
      : {}),
  };
}

export function applyDocOverrides(
  merged: MergedLinkOptions,
  ctx: LinkCreateContext,
): MergedLinkOptions {
  const next: MergedLinkOptions = { ...merged };

  if (merged.dataRoomId) {
    next.allowDownload = merged.allowDownload ?? false;
  } else if (ctx.documentDownloadOnly) {
    next.allowDownload = true;
  }

  if (ctx.isWatermarkFencingExempt) {
    next.enableWatermark = false;
    next.watermarkConfigId = undefined;
    next.watermarkText = undefined;
    next.watermarkImage = undefined;
    // v1 renders on PDF + image surfaces only.
    next.enableScreenFencing = false;
  }

  if (ctx.isMedia || !ctx.isPageConvertible) {
    next.enableCustomFields = false;
    next.customFields = undefined;
  }

  if (ctx.documentDownloadOnly) {
    next.enableWatermark = false;
  }

  if (!ctx.canEnableSearch) {
    next.enableSearch = false;
  }

  return next;
}

export function mergeFileRequestRow(
  preset: LinkPresetDetails,
  row: RowInput,
  destination: {
    fileRequestDataRoomId?: string | null | undefined;
    fileRequestNodeId?: string | null | undefined;
    fileRequestDataRoomNodeId?: string | null | undefined;
  },
): MergedLinkOptions {
  const rowAllowList = row.allowList?.trim();
  const rowDenyList = row.denyList?.trim();
  const enableAllowList = Boolean(
    rowAllowList || (preset.enableAllowList && preset.allowList.length),
  );
  const enableDenyList = Boolean(
    rowDenyList || (preset.enableDenyList && preset.denyList.length),
  );

  const allowList = rowAllowList ?? allowListFromPreset(preset);
  const denyList = rowDenyList ?? denyListFromPreset(preset);

  const enablePassword = row.password ? true : (preset.enablePassword ?? false);

  const emailAccess = resolveEmailAccess(row, preset);
  const { viewerManagePermissions, emailProtected, emailAuthenticated } =
    resolveManageEmail(
      row.viewerManagePermissions,
      {
        emailProtected: true,
        emailAuthenticated: true,
      },
      { requireVerifiedEmail: true },
    );

  return {
    name: row.name,
    linkType: "FILE_REQUEST_LINK",
    fileRequestDataRoomId: destination.fileRequestDataRoomId ?? null,
    fileRequestNodeId: destination.fileRequestNodeId ?? null,
    fileRequestDataRoomNodeId: destination.fileRequestDataRoomNodeId ?? null,
    viewerFolderUploadEnabled: row.viewerFolderUploadEnabled ?? false,
    viewerManagePermissions,
    emailProtected,
    emailAuthenticated,
    allowDownload: false,
    enableNotification: emailAccess.enableNotification,
    enablePassword,
    password: row.password ?? undefined,
    enableScreenshotProtection: false,
    enableScreenFencing: false,
    enableSearch: false,
    expiresAt: row.expiresAt ?? preset.expiresAt?.toISOString(),
    enableAllowList,
    allowList,
    enableDenyList,
    denyList,
    enableCustomMetaTag: preset.enableCustomMetaTag ?? false,
    metaTitle: preset.metaTitle ?? undefined,
    metaDescription: preset.metaDescription ?? undefined,
    metaImage: preset.metaImage ?? undefined,
    metaFavicon: preset.metaFavicon ?? undefined,
    enableAgreement: false,
    agreementId: undefined,
    enableWatermark: false,
    watermarkConfigId: undefined,
    watermarkText: undefined,
    enableCustomFields: false,
    customFields: undefined,
    tagIds: preset.tagIds.length > 0 ? [...preset.tagIds] : undefined,
    audienceType: "GENERAL",
    key: row.key,
    brandKitId: preset.brandKitId ?? null,
    pauseWhenMuted: false,
    disablePlaybackSpeedChange: false,
    disableFastForward: false,
  };
}
