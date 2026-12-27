"use client";

import { useMemo, type ReactElement } from "react";

import { buildZoomFullscreenToolbar } from "@/features/viewer/components/app/chrome/nav/viewerNavbarActions";
import { useViewerMessages } from "@/features/viewer/components/app/hooks/data/useViewerMessages";
import { getPdfPageDisplaySize } from "@/features/viewer/shared/utils/display/getPdfPageDisplaySize.ts";
import { isSafeLinkHref } from "@/features/viewer/shared/utils/links/linkHrefSafety";
import {
  getPdfLinkScaleFactor,
  scalePdfLinkCoords,
} from "@/features/viewer/shared/utils/links/pdfLinkCoordinates";

import type { PdfPage } from "./types";

type ViewerMessages = ReturnType<typeof useViewerMessages>;

interface SingleLayoutOptions {
  currentPageRecord: PdfPage | null;
  viewportSize: { width: number; height: number };
  zoom: number;
  pageSidePaddingPx: number;
  currentPage: number;
  handleLinkClick: (href: string, linkPageNumber?: number) => void;
  messages: ViewerMessages;
  zoomIn: () => void;
  zoomOut: () => void;
  ZOOM_MIN: number;
  ZOOM_MAX: number;
  cmdKey: string;
  isFullscreen: boolean;
  toggleFullscreen: () => void;
  allowDownload: boolean;
  isDownloading: () => boolean;
  handleDownload: () => void;
  hasLinks: boolean;
  onOpenLinks: () => void;
}

export function useSingleLayout({
  currentPageRecord,
  viewportSize,
  zoom,
  pageSidePaddingPx,
  currentPage,
  handleLinkClick,
  messages,
  zoomIn,
  zoomOut,
  ZOOM_MIN,
  ZOOM_MAX,
  cmdKey,
  isFullscreen,
  toggleFullscreen,
  allowDownload,
  isDownloading,
  handleDownload,
  hasLinks,
  onOpenLinks,
}: SingleLayoutOptions) {
  const { widthPx: displayWidthPx, heightPx: displayHeightPx } =
    getPdfPageDisplaySize({
      metaWidth: currentPageRecord?.metadata?.width,
      metaHeight: currentPageRecord?.metadata?.height,
      viewportWidth: viewportSize.width,
      sidePaddingPx: pageSidePaddingPx,
      zoom,
    });

  const scaleFactor = getPdfLinkScaleFactor(currentPageRecord, displayWidthPx);

  const headerActions = useMemo(
    () =>
      buildZoomFullscreenToolbar({
        zoomIn,
        zoomOut,
        zoom,
        zoomMin: ZOOM_MIN,
        zoomMax: ZOOM_MAX,
        cmdKey,
        isFullscreen,
        onToggleFullscreen: () => {
          void toggleFullscreen();
        },
        messages,
        allowDownload,
        onDownload: handleDownload,
        isDownloading: isDownloading(),
        includeLinks: hasLinks,
        onOpenLinks,
      }),
    [
      zoomIn,
      zoomOut,
      zoom,
      ZOOM_MIN,
      ZOOM_MAX,
      cmdKey,
      isFullscreen,
      messages,
      allowDownload,
      isDownloading,
      handleDownload,
      hasLinks,
      onOpenLinks,
      toggleFullscreen,
    ],
  );

  const pageLinkAreas = useMemo(() => {
    const links = currentPageRecord?.pageLinks || [];
    const areas: ReactElement[] = [];
    let linkIndex = 0;
    for (const link of links) {
      if (!link.href.trim() || !link.coords || !isSafeLinkHref(link.href)) {
        continue;
      }
      const scaledCoords = scalePdfLinkCoords(link.coords, scaleFactor);
      if (!scaledCoords || scaledCoords.split(",").length !== 4) {
        continue;
      }
      const coordsArray = scaledCoords.split(",").map(Number);
      if (coordsArray.some(Number.isNaN)) continue;

      const currentIndex = linkIndex++;
      areas.push(
        <area
          key={currentIndex}
          shape="rect"
          coords={scaledCoords}
          href={link.href}
          aria-label={messages.linkTo(link.href)}
          style={{ cursor: "pointer" }}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            handleLinkClick(link.href, currentPage);
          }}
          target="_blank"
          rel="noopener noreferrer"
        />,
      );
    }
    return areas;
  }, [currentPageRecord, scaleFactor, handleLinkClick, messages, currentPage]);

  return {
    displayWidthPx,
    displayHeightPx,
    headerActions,
    pageLinkAreas,
  };
}
