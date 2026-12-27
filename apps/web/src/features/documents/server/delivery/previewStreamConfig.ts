import "server-only";

import {
  requirePreviewFile,
  type OrgDocVersion,
} from "@/features/documents/server/versions/orgDocVersion";
import {
  getPreviewKind,
  type PreviewKind,
} from "@/features/documents/shared/delivery/documentPreview.ts";
import { ApiError } from "@/lib/api/errors";

export type StreamMeta = {
  fallbackMime: string;
  fallbackName: string;
};

const STREAM_BY_KIND: Record<PreviewKind, StreamMeta> = {
  pdf: {
    fallbackMime: "application/pdf",
    fallbackName: "document.pdf",
  },
  sheet: {
    fallbackMime:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    fallbackName: "workbook.xlsx",
  },
  csv: {
    fallbackMime: "text/csv",
    fallbackName: "data.csv",
  },
  image: {
    fallbackMime: "image/png",
    fallbackName: "image.png",
  },
  audio: {
    fallbackMime: "audio/mpeg",
    fallbackName: "audio.mp3",
  },
  video: {
    fallbackMime: "video/mp4",
    fallbackName: "video.mp4",
  },
};

export function resolvePreviewStream(version: OrgDocVersion["version"]): {
  kind: PreviewKind;
  meta: StreamMeta;
} {
  const kind = getPreviewKind({
    type: version.type,
    contentType: version.contentType,
    name: version.originalFileName,
    convertedPdfPath: version.convertedPdfPath,
  });
  if (!kind) {
    throw new ApiError({
      code: "bad_request",
      message: "Preview is not available for this document type",
    });
  }

  requirePreviewFile(version);
  return { kind, meta: STREAM_BY_KIND[kind] };
}
