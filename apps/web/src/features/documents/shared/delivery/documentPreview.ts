import {
  normalizeMime,
  PDF_MIME,
  PREVIEW_CAD_MIMES,
  PREVIEW_CSV_MIMES,
  PREVIEW_SHEET_MIMES,
} from "@/lib/constants/fileTypes";
import { getFileExtension } from "@/lib/utils/file/fileHelpers";

export type PreviewKind = "pdf" | "sheet" | "csv" | "image" | "audio" | "video";

type PreviewDoc = {
  type: string | null;
  contentType: string | null;
  name?: string | null | undefined;
  convertedPdfPath?: string | null | undefined;
  processing?:
    | {
        shouldShow?: boolean | undefined;
      }
    | undefined;
};

export type PreviewSelection = {
  id: string;
  kind: PreviewKind;
  name: string;
  /** Trash inspection: preview-only (downloads stay blocked server-side). */
  trashed?: boolean | undefined;
};

function getNormalizedExtension(
  fileName: string | null | undefined,
): string | null {
  if (!fileName) return null;
  const extension = getFileExtension(fileName);
  return extension?.toLowerCase() || null;
}

function isMimeInSet(
  contentType: string | null | undefined,
  supportedMimes: ReadonlySet<string>,
): boolean {
  const mime = normalizeMime(contentType);
  return mime !== "" && supportedMimes.has(mime);
}

function isSheetMime(contentType: string | null): boolean {
  return isMimeInSet(contentType, PREVIEW_SHEET_MIMES);
}

function isCsvMime(contentType: string | null): boolean {
  return isMimeInSet(contentType, PREVIEW_CSV_MIMES);
}

export function isDelimitedTextFile(params: {
  contentType: string | null;
  fileName?: string | null | undefined;
}): boolean {
  if (isCsvMime(params.contentType)) return true;

  const extension = getNormalizedExtension(params.fileName);

  return extension === "csv" || extension === "tsv";
}

function isImageMime(contentType: string | null): boolean {
  const mime = normalizeMime(contentType);

  if (!mime.startsWith("image/")) return false;

  return !PREVIEW_CAD_MIMES.has(mime);
}

function isAudioMime(contentType: string | null): boolean {
  return normalizeMime(contentType).startsWith("audio/");
}

function isVideoMime(contentType: string | null): boolean {
  return normalizeMime(contentType).startsWith("video/");
}

function buildDocumentUrl(
  documentId: string,
  action: "preview" | "download",
  dataroomId?: string | null,
  trashed?: boolean | undefined,
  space?: "personal" | undefined,
): string {
  const baseUrl =
    action === "download"
      ? `/api/internal/documents/${encodeURIComponent(documentId)}/download`
      : `/api/v1/documents/${encodeURIComponent(documentId)}/preview`;

  const params = new URLSearchParams();
  if (dataroomId) params.set("dataroomId", dataroomId);
  if (trashed) params.set("trashed", "1");
  if (space === "personal") params.set("space", "personal");
  const query = params.toString();

  return query ? `${baseUrl}?${query}` : baseUrl;
}

export function docPreviewUrl(
  documentId: string,
  dataroomId?: string,
  trashed?: boolean | undefined,
): string {
  return buildDocumentUrl(documentId, "preview", dataroomId, trashed);
}

export function docDownloadUrl(
  documentId: string,
  dataroomId?: string,
  space?: "personal" | undefined,
): string {
  return buildDocumentUrl(documentId, "download", dataroomId, undefined, space);
}

export function docVersionDownloadUrl(
  documentId: string,
  versionId: string,
  dataroomId?: string,
): string {
  const baseUrl =
    `/api/internal/documents/${encodeURIComponent(documentId)}` +
    `/versions/${encodeURIComponent(versionId)}/download`;

  if (!dataroomId) return baseUrl;

  const params = new URLSearchParams({ dataroomId });

  return `${baseUrl}?${params.toString()}`;
}

function isInlineView(kind: PreviewKind | null): kind is "sheet" | "csv" {
  return kind === "sheet" || kind === "csv";
}

export function viewInlineKind(version: PreviewDoc): "sheet" | "csv" | null {
  const kind = getPreviewKind(version);

  return isInlineView(kind) ? kind : null;
}

export function getPreviewKind(document: PreviewDoc): PreviewKind | null {
  if (document.processing?.shouldShow) return null;

  const mime = normalizeMime(document.contentType);

  if (document.type === "pdf" || mime === PDF_MIME) {
    return "pdf";
  }

  if (
    (document.type === "docs" || document.type === "slides") &&
    document.convertedPdfPath
  ) {
    return "pdf";
  }

  if (
    isDelimitedTextFile({
      contentType: document.contentType,
      fileName: document.name,
    })
  ) {
    return "csv";
  }

  if (isSheetMime(document.contentType)) {
    return "sheet";
  }

  if (document.type === "image" || isImageMime(document.contentType)) {
    return "image";
  }

  if (document.type === "audio" || isAudioMime(document.contentType)) {
    return "audio";
  }

  if (document.type === "video" || isVideoMime(document.contentType)) {
    return "video";
  }

  return null;
}
