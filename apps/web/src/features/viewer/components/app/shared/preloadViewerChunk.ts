"use client";

import type { DataroomPreviewDocument } from "@/features/datarooms/server";
import {
  inferViewerKind,
  type ViewerKind,
} from "@/features/viewer/components/app/chrome/nav/viewerKind";

export function preloadViewerChunk(kind: ViewerKind | null | undefined): void {
  if (typeof window === "undefined") return;
  if (!kind) return;

  switch (kind) {
    case "pdf":
      void import("@/features/viewer/components/app/viewer/viewers/pdf/PdfOuterZoomViewer");
      void import("@/features/viewer/components/app/viewer/viewers/pdf/PdfSingleZoomViewer");
      void import("@/features/viewer/components/app/viewer/viewers/pdf/PdfUrlFallbackViewer");
      return;
    case "image":
      void import("@/features/viewer/components/app/viewer/viewers/image/ImageOuterZoomViewer");
      return;
    case "video":
      void import("@/features/viewer/components/app/viewer/viewers/video/VideoViewer");
      return;
    case "audio":
      void import("@/features/viewer/components/app/viewer/viewers/audio/AudioViewer");
      return;
    case "sheet":
      void import("@/features/viewer/components/app/viewer/viewers/sheet/SheetViewer");
      return;
    case "notion":
      void import("@/features/viewer/components/app/viewer/viewers/document/NotionViewer");
      return;
    case "link":
      void import("@/features/viewer/components/app/viewer/viewers/document/LinkViewer");
      return;
    case "cad":
      void import("@/features/viewer/components/app/viewer/viewers/document/CadDocumentViewer");
      void import("@/features/viewer/components/app/chrome/shell/header/DownloadOnlyViewer");
      return;
    case "download_only":
      void import("@/features/viewer/components/app/chrome/shell/header/DownloadOnlyViewer");
      return;
    default:
      return;
  }
}

export function warmPreviewDocViewer(doc: DataroomPreviewDocument): void {
  const version = doc.document.versions[0];
  preloadViewerChunk(
    inferViewerKind({
      type: version?.type,
      contentType: version?.contentType,
      downloadOnly: doc.document.downloadOnly,
    }),
  );
}
