"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Trans } from "@lingui/react/macro";

import { cn } from "@hvelv/ui/lib/utils";
import { contentWidth } from "@hvelv/ui/lib/viewerSize";

import {
  buildDownloadAction,
  buildFullscreenAction,
  buildZoomToolbarActions,
} from "@/features/viewer/components/app/chrome/nav/viewerNavbarActions";
import { AwayPoster } from "@/features/viewer/components/app/chrome/shell/boot/AwayPoster";
import { ViewerSkeleton } from "@/features/viewer/components/app/chrome/shell/boot/ViewerSkeleton";
import { ScreenFencingGuard } from "@/features/viewer/components/app/chrome/shell/header/ScreenFencingGuard";
import { ViewerHeader } from "@/features/viewer/components/app/chrome/shell/header/ViewerHeader";
import { ViewerHeaderBadges } from "@/features/viewer/components/app/chrome/shell/header/ViewerHeaderBadges";
import { AskQuestionDialog } from "@/features/viewer/components/app/dialogs/AskQuestionDialog";
import { useViewerDownload } from "@/features/viewer/components/app/hooks/data/download/useViewerDownload";
import { useReady } from "@/features/viewer/components/app/hooks/data/useReady";
import { useViewerNavbar } from "@/features/viewer/components/app/hooks/nav/useViewerNavbar";
import { useDelayedSkeleton } from "@/features/viewer/hooks/zoom/useDelayedSkeleton";

import { ImageZoomPageContent } from "./ImageZoomPageContent";
import { useImageOuterZoomViewer } from "./useImageOuterZoomViewer";

interface ImageOuterZoomViewerProps {
  file?: string | undefined;
  linkId: string;
  allowDownload?: boolean | undefined;
  guards?: boolean | undefined;
  documentId?: string | undefined;
  viewId?: string | undefined;
  viewAssetToken?: string | undefined;
  organizationId?: string | undefined;
  dataRoomId?: string | undefined;
  enableQA?: boolean | undefined;
  versionNumber?: number | undefined;
  isPreview?: boolean | undefined;
  domain?: string | null | undefined;
  domainKey?: string | null | undefined;
}

export function ImageOuterZoomViewer({
  file = "",
  linkId,
  allowDownload = false,
  guards = false,
  documentId,
  viewId,
  viewAssetToken,
  organizationId,
  dataRoomId,
  enableQA = false,
  versionNumber,
  isPreview = false,
  domain,
  domainKey,
}: ImageOuterZoomViewerProps) {
  const [isAskOpen, setAskOpen] = useState(false);
  const { ready, onReady } = useReady(file);
  const showBootSkeleton = useDelayedSkeleton(!ready);
  const navbar = useViewerNavbar({
    linkId,
    domain,
    domainKey,
    dataRoomId,
    isPreview,
    enableQA,
    onAskQuestion: () => setAskOpen(true),
  });
  const { messages } = navbar;
  const IMAGE_SIDE_PADDING_PX = 12;
  const IMAGE_GAP_PX = 12;

  const {
    zoom,
    zoomIn,
    zoomOut,
    ZOOM_MIN,
    ZOOM_MAX,
    cmdKey,
    fullscreenRef,
    isFullscreen,
    toggleFullscreen,
    fullscreenBlocked,
    setContainerNode,
    viewportSize,
    blur,
    blocked,
    updateActivity,
    isInactive,
    inactiveSince,
  } = useImageOuterZoomViewer({
    file,
    linkId,
    guards,
    documentId,
    viewId,
    dataRoomId,
    isPreview,
    versionNumber,
    ready,
  });

  const { handleDownload, isDownloading } = useViewerDownload({
    linkId,
    viewId,
    viewAssetToken,
    documentId,
    allowDownload,
    isPreview,
    messages: {
      loading: messages.downloadingImage,
      success: messages.imageDownloaded,
      error: messages.failedDownloadImage,
    },
  });

  const loadedImagesRef = useRef<Set<string>>(new Set());

  // Keyed by URL and add-only: reset per file so a long viewing session
  // cannot accumulate every visited image URL.
  useEffect(() => {
    loadedImagesRef.current.clear();
  }, [file]);

  const headerActions = useMemo(() => {
    const actions = [
      ...buildZoomToolbarActions({
        zoomIn,
        zoomOut,
        zoom,
        zoomMin: ZOOM_MIN,
        zoomMax: ZOOM_MAX,
        cmdKey,
        messages,
      }),
      buildFullscreenAction({
        isFullscreen,
        hidden: fullscreenBlocked,
        onToggle: () => {
          void toggleFullscreen();
        },
        messages,
      }),
    ];

    if (allowDownload) {
      actions.push(
        buildDownloadAction({
          onClick: handleDownload,
          tooltip: messages.downloadImage,
          messages,
          disabled: isDownloading(),
        }),
      );
    }

    return actions;
  }, [
    zoomIn,
    zoomOut,
    zoom,
    ZOOM_MIN,
    ZOOM_MAX,
    cmdKey,
    messages,
    isFullscreen,
    fullscreenBlocked,
    allowDownload,
    isDownloading,
    handleDownload,
    toggleFullscreen,
  ]);

  const maxWidth = contentWidth(viewportSize.width, IMAGE_SIDE_PADDING_PX);

  if (!file) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <p className="text-inherit opacity-80">
            <Trans>No image available</Trans>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div ref={fullscreenRef} className="flex h-full flex-col">
      <ViewerHeader
        navbar={navbar}
        actions={headerActions}
        badge={<ViewerHeaderBadges zoom={zoom} />}
      />

      <div
        className={cn("relative flex flex-1 overflow-hidden", "bg-background")}
      >
        {showBootSkeleton ? (
          <div className="absolute inset-0 z-10">
            <ViewerSkeleton kind="image" />
          </div>
        ) : null}
        <div
          ref={setContainerNode}
          className={cn("h-full w-full overflow-auto", blur)}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
        >
          <ImageZoomPageContent
            key={file}
            file={file}
            loadedImagesRef={loadedImagesRef}
            zoom={zoom}
            maxWidth={maxWidth}
            viewportSize={viewportSize}
            imageSidePaddingPx={IMAGE_SIDE_PADDING_PX}
            imageGapPx={IMAGE_GAP_PX}
            onReady={onReady}
          />
        </div>
      </div>
      <AwayPoster
        isVisible={isInactive}
        inactivityThreshold={60000}
        inactiveSince={inactiveSince}
        onDismiss={updateActivity}
      />
      <ScreenFencingGuard blocked={blocked} />
      {enableQA && dataRoomId && organizationId && (
        <AskQuestionDialog
          isOpen={isAskOpen}
          onClose={() => setAskOpen(false)}
          dataRoomId={dataRoomId}
          documentId={documentId}
        />
      )}
    </div>
  );
}
