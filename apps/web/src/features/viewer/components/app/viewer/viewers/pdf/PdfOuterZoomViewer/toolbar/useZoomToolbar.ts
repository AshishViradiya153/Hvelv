"use client";

import { useMemo } from "react";

import { buildZoomFullscreenToolbar } from "@/features/viewer/components/app/chrome/nav/viewerNavbarActions";
import { useViewerMessages } from "@/features/viewer/components/app/hooks/data/useViewerMessages";

type ViewerMessages = ReturnType<typeof useViewerMessages>;

interface ZoomToolbarOptions {
  zoomIn: () => void;
  zoomOut: () => void;
  zoom: number;
  zoomMin: number;
  zoomMax: number;
  cmdKey: string;
  isFullscreen: boolean;
  toggleFullscreen: () => void;
  fullscreenBlocked?: boolean | undefined;
  messages: ViewerMessages;
  allowDownload: boolean;
  onDownload: () => void;
  isDownloading: () => boolean;
  hasLinks: boolean;
  onOpenLinks: () => void;
}

export function useZoomToolbar({
  zoomIn,
  zoomOut,
  zoom,
  zoomMin,
  zoomMax,
  cmdKey,
  isFullscreen,
  toggleFullscreen,
  fullscreenBlocked,
  messages,
  allowDownload,
  onDownload,
  isDownloading,
  hasLinks,
  onOpenLinks,
}: ZoomToolbarOptions) {
  const headerActions = useMemo(
    () =>
      buildZoomFullscreenToolbar({
        zoomIn,
        zoomOut,
        zoom,
        zoomMin,
        zoomMax,
        cmdKey,
        isFullscreen,
        fullscreenBlocked,
        onToggleFullscreen: () => {
          void toggleFullscreen();
        },
        messages,
        allowDownload,
        onDownload,
        isDownloading: isDownloading(),
        includeLinks: hasLinks,
        onOpenLinks,
      }),
    [
      zoomIn,
      zoomOut,
      zoom,
      zoomMin,
      zoomMax,
      cmdKey,
      isFullscreen,
      fullscreenBlocked,
      messages,
      allowDownload,
      isDownloading,
      onDownload,
      hasLinks,
      toggleFullscreen,
      onOpenLinks,
    ],
  );

  return { headerActions };
}
