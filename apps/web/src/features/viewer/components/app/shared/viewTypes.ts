import type { PageProcessingStatus } from "@hvelv/db/enums";

import { safeInviteToken } from "@/features/auth";
import type { DataroomPreview } from "@/features/datarooms/server";
import type { CustomFieldInput } from "@/features/links";

export { linkHasViewerGate } from "@/features/viewer/shared/view/links/access/linkAccess.ts";

/** Conversion states a viewer can render; COMPLETED-with-no-pages is a
 *  storage bug, not a state, so it stays out. */
export type ViewProcessingStatus = Exclude<PageProcessingStatus, "COMPLETED">;

export interface DocumentViewPayload {
  file?: string | undefined;
  pages?:
    | Array<{ url: string; pageNumber: number; file?: string | undefined }>
    | undefined;
  fileType?: string | undefined;
  contentType?: string | null | undefined;
  viewerEmail?: string | undefined;
  totalPages?: number | undefined;
  downloadOnly?: boolean | undefined;
  documentName?: string | undefined;
  viewId?: string | undefined;
  viewerId?: string | null | undefined;
  viewAssetToken?: string | undefined;
  versionNumber?: number | undefined;
  externalUri?: string | undefined;
  viewOrientation?: "HORIZONTAL" | "VERTICAL" | undefined;
  pauseWhenMuted?: boolean | undefined;
  disablePlaybackSpeedChange?: boolean | undefined;
  disableFastForward?: boolean | undefined;
  canDownload?: boolean | undefined;
  enableQA?: boolean | undefined;
  /** docs/slides with no pages yet; pdf keeps its original-file fallback. */
  processingStatus?: ViewProcessingStatus | undefined;
  /** True when the viewer can offer text search (a servable PDF exists). */
  searchablePdf?: boolean | undefined;
  allowDownload?: boolean | undefined;
  enableSearch?: boolean | undefined;
  enableScreenshotProtection?: boolean | undefined;
  enableScreenFencing?: boolean | undefined;
  customFields?: Array<CustomFieldInput> | undefined;
}

interface DataroomViewPayload {
  viewId?: string | undefined;
  viewerId?: string | null | undefined;
  viewAssetToken?: string | undefined;
  previewData?: DataroomPreview | undefined;
  viewerEmail?: string | undefined;
}

export type ViewPayload = DocumentViewPayload & Partial<DataroomViewPayload>;

export function previewTokenFrom(searchParams: {
  [key: string]: string | string[] | undefined;
}): string | undefined {
  const token = searchParams["previewToken"];
  return typeof token === "string" ? token : undefined;
}

/** Authorization still happens server-side via resolveInvite. */
export function safeInviteTokenFrom(searchParams: {
  [key: string]: string | string[] | undefined;
}): string | undefined {
  return safeInviteToken(searchParams["invite"]);
}

function toMediaSettings(data: {
  pauseWhenMuted?: boolean | null | undefined;
  disablePlaybackSpeedChange?: boolean | null | undefined;
  disableFastForward?: boolean | null | undefined;
}): {
  pauseWhenMuted: boolean;
  disablePlaybackSpeedChange: boolean;
  disableFastForward: boolean;
} {
  return {
    pauseWhenMuted: data.pauseWhenMuted ?? false,
    disablePlaybackSpeedChange: data.disablePlaybackSpeedChange ?? false,
    disableFastForward: data.disableFastForward ?? false,
  };
}

export { hasContent as hasViewContent } from "@/features/viewer/shared/view/links/access/viewDataUtils.ts";

export function toViewPayload(data: DocumentViewPayload): DocumentViewPayload {
  const mediaSettings = toMediaSettings(data);

  return {
    file: data.file,
    pages: data.pages,
    fileType: data.fileType,
    contentType: data.contentType,
    viewerEmail: data.viewerEmail,
    totalPages: data.totalPages,
    downloadOnly: data.downloadOnly,
    documentName: data.documentName,
    viewId: data.viewId,
    viewerId: data.viewerId,
    viewAssetToken: data.viewAssetToken,
    versionNumber: data.versionNumber,
    allowDownload: data.allowDownload,
    enableSearch: data.enableSearch,
    enableScreenshotProtection: data.enableScreenshotProtection,
    enableScreenFencing: data.enableScreenFencing,
    externalUri: data.externalUri,
    viewOrientation: data.viewOrientation,
    canDownload: data.canDownload,
    enableQA: data.enableQA,
    processingStatus: data.processingStatus,
    searchablePdf: data.searchablePdf,
    customFields: data.customFields,
    ...mediaSettings,
  };
}
