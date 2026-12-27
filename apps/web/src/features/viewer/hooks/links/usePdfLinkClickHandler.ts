"use client";

import { useCallback } from "react";

import { resolvePdfLinkTarget } from "@/features/viewer/shared/utils/links/pdfLinkTarget";

interface PdfLinkTrackingContext {
  linkId?: string | undefined;
  viewId?: string | undefined;
  documentId?: string | undefined;
  dataRoomId?: string | undefined;
  versionNumber?: number | undefined;
  isPreview?: boolean | undefined;
}

interface PdfLinkClickHandlerOptions extends PdfLinkTrackingContext {
  currentPageNumber: number;
  navigateToPage: (pageNumber: number) => void;
  onCloseLinksSheet?: (() => void) | undefined;
}

export function usePdfLinkClickHandler({
  currentPageNumber,
  navigateToPage,
  onCloseLinksSheet,
  linkId,
  viewId,
  documentId,
  dataRoomId,
  versionNumber,
  isPreview,
}: PdfLinkClickHandlerOptions) {
  return useCallback(
    (href: string, linkPageNumber?: number) => {
      const target = resolvePdfLinkTarget(href, window.location.href);
      if (!target) return;

      if (target.kind === "page") {
        onCloseLinksSheet?.();
        navigateToPage(target.pageNumber);
        return;
      }

      if (target.kind === "handoff") {
        onCloseLinksSheet?.();
        window.location.assign(target.url);
        return;
      }

      if (linkId && viewId && documentId && !isPreview) {
        import("@/features/viewer/components/app/shared/reliableTracking")
          .then(({ trackLinkClickReliably }) => {
            void trackLinkClickReliably({
              linkId,
              viewId,
              documentId,
              dataroomId: dataRoomId || null,
              pageNumber: linkPageNumber ?? currentPageNumber,
              versionNumber: versionNumber ?? 1,
              href,
              redirectUrl: target.url,
              isPreview,
            });
          })
          .catch((error: unknown) => {
            console.warn("Failed to track link click:", error);
          });
      }

      window.open(target.url, "_blank", "noopener,noreferrer");
      onCloseLinksSheet?.();
    },
    [
      currentPageNumber,
      navigateToPage,
      onCloseLinksSheet,
      linkId,
      viewId,
      documentId,
      dataRoomId,
      versionNumber,
      isPreview,
    ],
  );
}
