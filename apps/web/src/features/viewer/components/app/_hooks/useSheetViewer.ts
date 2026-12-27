import { useEffect, useRef, type RefObject } from "react";

import { trackLinkClickReliably } from "@/features/viewer/components/app/shared/reliableTracking";
import { isExternalHttpUrl } from "@/features/viewer/shared/utils/links/pdfLinkTarget";
import { usePageViewTracking } from "@/lib/tracking/usePageViewTracking";

interface SheetPageTrackingOptions {
  validSheetIndex: number;
  sheetCount: number;
  viewId?: string | undefined;
  isPreview: boolean;
  documentId?: string | undefined;
  linkId?: string | undefined;
  dataRoomId?: string | undefined;
  versionNumber: number | undefined;
  ready: boolean;
}

export function useSheetPageTracking({
  validSheetIndex,
  sheetCount,
  viewId,
  isPreview,
  documentId,
  linkId,
  dataRoomId,
  versionNumber,
  ready,
}: SheetPageTrackingOptions) {
  // Each sheet is reported as a page.
  const { updateActivity, isInactive, inactiveSince } = usePageViewTracking(
    {
      linkId: linkId ?? "",
      documentId,
      viewId,
      dataRoomId,
      versionNumber,
      isPreview,
      enabled: ready,
    },
    validSheetIndex + 1,
    sheetCount,
  );

  return { updateActivity, isInactive, inactiveSince };
}

interface SheetLinkClickOptions {
  validSheetIndex: number;
  linkId?: string | undefined;
  isPreview: boolean;
  viewId?: string | undefined;
  documentId?: string | undefined;
  dataRoomId?: string | undefined;
  versionNumber: number | undefined;
}

function findAnchorFromComposedPath(
  event: MouseEvent,
): HTMLAnchorElement | null {
  for (const node of event.composedPath()) {
    if (node instanceof HTMLAnchorElement && node.hasAttribute("href")) {
      return node;
    }
  }
  return null;
}

export function useSheetLinkClicks({
  validSheetIndex,
  linkId,
  isPreview,
  viewId,
  documentId,
  dataRoomId,
  versionNumber,
}: SheetLinkClickOptions): RefObject<HTMLDivElement | null> {
  const viewerContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!linkId || isPreview) return;

    const handleLinkClick = (event: MouseEvent) => {
      const link = findAnchorFromComposedPath(event);
      if (!link?.href) return;

      const href = link.href;
      if (!isExternalHttpUrl(href)) return;

      const viewerRoot = viewerContainerRef.current;
      if (!viewerRoot) return;

      const linkInViewer = viewerRoot.contains(link);
      let linkFromViewerTooltip = false;
      if (!linkInViewer) {
        const tooltipContent = link.closest("[data-slot='tooltip-content']");
        const contentId = tooltipContent?.id;
        if (contentId) {
          const trigger = document.querySelector(
            `[aria-describedby~="${CSS.escape(contentId)}"]`,
          );
          linkFromViewerTooltip = Boolean(
            trigger && viewerRoot.contains(trigger),
          );
        }
      }

      if (!linkInViewer && !linkFromViewerTooltip) return;

      void trackLinkClickReliably({
        linkId,
        viewId: viewId ?? null,
        documentId: documentId ?? null,
        dataroomId: dataRoomId ?? null,
        pageNumber: validSheetIndex + 1,
        versionNumber: versionNumber ?? 1,
        href,
        redirectUrl: href,
        isPreview,
      }).catch((error: unknown) => {
        console.warn("Failed to track link click:", error);
      });
    };

    document.addEventListener("click", handleLinkClick, true);
    return () => document.removeEventListener("click", handleLinkClick, true);
  }, [
    linkId,
    isPreview,
    viewId,
    documentId,
    dataRoomId,
    versionNumber,
    validSheetIndex,
  ]);

  return viewerContainerRef;
}
