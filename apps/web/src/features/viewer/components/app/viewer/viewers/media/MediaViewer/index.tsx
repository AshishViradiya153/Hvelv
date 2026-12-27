"use client";

import { cn } from "@hvelv/ui/lib/utils";
import { MediaProvider } from "@hvelv/ui/videoPlayer";

import { ScaffoldContainer } from "@/components/layouts/Scaffold";
import { ScreenFencingGuard } from "@/features/viewer/components/app/chrome/shell/header/ScreenFencingGuard";
import { ViewerHeader } from "@/features/viewer/components/app/chrome/shell/header/ViewerHeader";
import { AskQuestionDialog } from "@/features/viewer/components/app/dialogs/AskQuestionDialog";
import { PlaybackAwareAwayPoster } from "@/features/viewer/components/app/viewer/media/PlaybackAwareAwayPoster";

import { SkipIndicator } from "./controls/SkipIndicator";
import { KeyboardShortcuts } from "./KeyboardShortcuts";
import { MediaElement } from "./MediaElement";
import { MediaPlayerWithControls } from "./MediaPlayerWithControls";
import { MediaTrackingWrapper } from "./MediaTrackingWrapper";
import { PlayerHooks } from "./PlayerHooks";
import type { MediaViewerProps } from "./types";
import { useMediaViewer } from "./useMediaViewer";

export function MediaViewer(props: MediaViewerProps) {
  const {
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
    missingViewIdMessage,
    settings,
  } = useMediaViewer(props);

  const {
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
  } = settings;

  const isVideo = element === "video";
  const maybeToggleFullscreen = isVideo ? onToggleFullscreen : undefined;

  if (!viewId) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <p className="text-inherit opacity-80">{missingViewIdMessage}</p>
          <p className="mt-2 text-sm text-inherit opacity-60">
            {messages.viewIdRequiredForAnalytics}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div ref={fullscreenRef} className="flex h-svh flex-col">
      <ViewerHeader navbar={navbar} actions={headerActions} />
      <div className={cn("flex min-h-0 flex-1 flex-col", "bg-black")}>
        <ScaffoldContainer
          size="default"
          className="flex h-[calc(100%-53px)] flex-col p-0"
        >
          <div
            className={cn(
              "relative flex h-full w-full items-center justify-center",
              blur,
            )}
          >
            <MediaProvider>
              <MediaTrackingWrapper
                element={element}
                linkId={linkId}
                documentId={documentId}
                viewId={viewId}
                viewerId={viewerId}
                organizationId={organizationId}
                dataRoomId={dataRoomId}
                versionNumber={versionNumber}
                isPreview={isPreview}
              />
              <KeyboardShortcuts
                disableFastForward={disableFastForward}
                onToggleFullscreen={maybeToggleFullscreen}
              />
              <PlayerHooks pauseWhenMuted={pauseWhenMuted} />
              <MediaElement src={file ?? ""} />
              <MediaPlayerWithControls
                element={element}
                allowDownload={allowDownload}
                disablePlaybackSpeedChange={disablePlaybackSpeedChange}
                disableFastForward={disableFastForward}
                onDownload={handleDownload}
                isDownloading={isDownloading()}
                onToggleFullscreen={maybeToggleFullscreen}
              />
              <SkipIndicator />
              <PlaybackAwareAwayPoster isPreview={isPreview} />
            </MediaProvider>
          </div>
        </ScaffoldContainer>
      </div>
      <ScreenFencingGuard blocked={blocked} />
      {enableQA && dataRoomId && organizationId && (
        <AskQuestionDialog
          isOpen={isAskOpen}
          onClose={() => {
            setAskOpen(false);
          }}
          dataRoomId={dataRoomId}
          documentId={documentId}
        />
      )}
    </div>
  );
}

export type { MediaViewerProps } from "./types";
