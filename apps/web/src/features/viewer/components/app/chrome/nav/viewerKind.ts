import {
  isEffectiveDownloadOnly,
  resolveDocumentIconCategory,
} from "@/lib/constants/fileTypes";

export type ViewerKind =
  | "download_only"
  | "notion"
  | "link"
  | "pdf"
  | "image"
  | "video"
  | "audio"
  | "sheet"
  | "cad";

type KindSource = {
  type?: string | null | undefined;
  downloadOnly?: boolean | null | undefined;
  contentType?: string | null | undefined;
  fileSize?: number | null | undefined;
};

type ViewKindHints = {
  fileType?: string | null | undefined;
  contentType?: string | null | undefined;
  downloadOnly?: boolean | null | undefined;
};

function categoryToViewerKind(
  category: string | null | undefined,
): ViewerKind | null {
  switch (category) {
    case "notion":
      return "notion";
    case "link":
      return "link";
    case "pdf":
    case "docs":
    case "slides":
      return "pdf";
    case "image":
      return "image";
    case "video":
      return "video";
    case "audio":
      return "audio";
    case "sheet":
      return "sheet";
    case "cad":
      return "cad";
    case "zip":
    case "map":
    case "email":
      return "download_only";
    case null:
    case undefined:
    default:
      return null;
  }
}

export function inferViewerKind(
  doc: KindSource | null | undefined,
): ViewerKind | null {
  if (!doc) return null;

  if (
    isEffectiveDownloadOnly({
      downloadOnly: doc.downloadOnly,
      type: doc.type,
      contentType: doc.contentType,
      fileSize: doc.fileSize,
    })
  ) {
    return "download_only";
  }

  const fromCategory = categoryToViewerKind(
    resolveDocumentIconCategory(doc.type, doc.contentType),
  );
  if (fromCategory) return fromCategory;

  const mimeType = doc.type?.trim().toLowerCase() ?? "";
  if (mimeType === "application/pdf") return "pdf";
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("video/")) return "video";
  if (mimeType.startsWith("audio/")) return "audio";

  return null;
}

/** Live view hints win; the document profile is the fallback. */
export function resolveViewerKind(input: {
  document?: KindSource | null | undefined;
  viewPayload?: ViewKindHints | null | undefined;
}): ViewerKind | null {
  const { document, viewPayload } = input;

  if (viewPayload?.downloadOnly) return "download_only";

  if (viewPayload?.fileType || viewPayload?.contentType) {
    const fromView = inferViewerKind({
      type: viewPayload.fileType,
      contentType: viewPayload.contentType,
      downloadOnly: viewPayload.downloadOnly,
    });
    if (fromView) return fromView;
  }

  return inferViewerKind(document);
}
