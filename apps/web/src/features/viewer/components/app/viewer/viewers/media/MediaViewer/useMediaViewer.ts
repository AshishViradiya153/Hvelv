import { useCallback, useMemo, useRef, useState } from "react";

import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import { useScreenFencing } from "@/features/viewer/components/app/_hooks/useScreenFencing";
import {
  buildDownloadAction,
  buildFullscreenAction,
} from "@/features/viewer/components/app/chrome/nav/viewerNavbarActions";
import { useViewerDownload } from "@/features/viewer/components/app/hooks/data/download/useViewerDownload";
import { useViewerNavbar } from "@/features/viewer/components/app/hooks/nav/useViewerNavbar";
import { useFullscreen } from "@/features/viewer/hooks/zoom/useFullscreen";

import type { MediaViewerProps } from "./types";

export function useMediaViewer(props: MediaViewerProps) {
  const {
    element,
    file,
    linkId,
    documentId,
    viewId,
    viewAssetToken,
    viewerId,
    organizationId,
    dataRoomId,
    versionNumber = 1,
    allowDownload = false,
    enableQA = false,
    guards = false,
    isPreview = false,
    pauseWhenMuted = false,
    disablePlaybackSpeedChange = false,
    disableFastForward = false,
    domain,
    domainKey,
  } = props;

  const isVideo = element === "video";
  const [isAskOpen, setAskOpen] = useState(false);

  const navbar = useViewerNavbar({
    linkId,
    domain,
    domainKey,
    dataRoomId,
    enableQA,
    onAskQuestion: () => {
      setAskOpen(true);
    },
  });
  const { messages } = navbar;

  const fullscreenRef = useRef<HTMLDivElement>(null);
  const { isFullscreen, toggleFullscreen } = useFullscreen(fullscreenRef);

  const { blur, blocked } = useScreenFencing(guards);

  const { handleDownload, isDownloading } = useViewerDownload({
    linkId,
    viewId,
    viewAssetToken,
    documentId,
    allowDownload,
    isPreview,
    messages: isVideo
      ? {
          loading: messages.downloadingVideo,
          success: messages.videoDownloaded,
          error: messages.failedDownloadFile,
        }
      : {
          loading: messages.downloadingAudio,
          success: messages.audioDownloaded,
          error: messages.failedDownloadAudio,
        },
  });

  const onToggleFullscreen = useCallback(() => {
    void toggleFullscreen();
  }, [toggleFullscreen]);

  const headerActions = useMemo(() => {
    const actions = [];

    if (isVideo) {
      actions.push(
        buildFullscreenAction({
          isFullscreen,
          onToggle: onToggleFullscreen,
          messages,
        }),
      );
    }

    if (allowDownload) {
      actions.push(
        buildDownloadAction({
          onClick: handleDownload,
          tooltip: isVideo ? messages.downloadVideo : messages.downloadAudio,
          messages,
          disabled: isDownloading(),
        }),
      );
    }

    return actions;
  }, [
    isVideo,
    isFullscreen,
    onToggleFullscreen,
    allowDownload,
    isDownloading,
    handleDownload,
    messages,
  ]);

  useKeyboardShortcut(["k"], () => {
    if (enableQA && dataRoomId && organizationId) {
      setAskOpen(true);
    }
  });

  return {
    element,
    navbar,
    messages,
    fullscreenRef,
    onToggleFullscreen,
    headerActions,
    handleDownload,
    isDownloading,
    blur,
    blocked,
    isAskOpen,
    setAskOpen,
    missingViewIdMessage: isVideo ? messages.videoViewer : messages.audioViewer,
    settings: {
      file,
      linkId,
      documentId,
      viewId,
      viewerId,
      organizationId,
      dataRoomId,
      versionNumber,
      allowDownload,
      enableQA,
      isPreview,
      pauseWhenMuted,
      disablePlaybackSpeedChange,
      disableFastForward,
    },
  };
}
