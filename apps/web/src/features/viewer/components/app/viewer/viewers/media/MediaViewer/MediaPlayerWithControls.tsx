import { useState } from "react";

import { Download } from "@hvelv/ui/components/icons";
import { useMediaQuery } from "@hvelv/ui/hooks/useMediaQuery";
import { cn } from "@hvelv/ui/lib/utils";
import {
  AudioArtwork,
  ControlsContainer,
  isControlInteraction,
  LoadingIndicator,
  Media,
  MediaControlButton,
  PlayerContainer,
  PreviewTimeline,
  useIdle,
  useMediaStore,
  usePlayer,
} from "@hvelv/ui/videoPlayer";

import { ViewerFileLoadError } from "@/features/viewer/components/app/chrome/shell/boot/ViewerFileLoadError";
import { useViewerMessages } from "@/features/viewer/components/app/hooks/data/useViewerMessages";

import { PlaybackRateControl } from "./controls/PlaybackRateControl";
import { PlaybackStateControl } from "./controls/PlaybackStateControl";
import { SkipBackwardControl } from "./controls/SkipBackwardControl";
import { SkipForwardControl } from "./controls/SkipForwardControl";
import { TimelineTimeDisplay } from "./controls/TimelineTimeDisplay";
import { VolumeGroupControl } from "./controls/VolumeGroupControl";
import type { MediaElement } from "./types";
import { useForwardSeekGuard } from "./useForwardSeekGuard";

const COARSE_POINTER_QUERY = "(pointer: coarse)";

export function MediaPlayerWithControls({
  element,
  allowDownload,
  disablePlaybackSpeedChange = false,
  disableFastForward = false,
  onDownload,
  isDownloading = false,
  onToggleFullscreen,
}: {
  element: MediaElement;
  allowDownload: boolean;
  disablePlaybackSpeedChange?: boolean | undefined;
  disableFastForward?: boolean | undefined;
  onDownload?: (() => void) | undefined;
  isDownloading?: boolean | undefined;
  onToggleFullscreen?: (() => void) | undefined;
}) {
  const messages = useViewerMessages();
  const forwardSeekGuard = useForwardSeekGuard(disableFastForward);
  const [isHovering, setIsHovering] = useState(false);
  const [hasFocusWithin, setHasFocusWithin] = useState(false);
  const isIdle = useIdle(2000);
  const status = useMediaStore((state) => state.status);
  const { togglePaused } = usePlayer();

  const isCoarsePointer = useMediaQuery(COARSE_POINTER_QUERY);

  const showControls =
    isHovering ||
    hasFocusWithin ||
    !isIdle ||
    status === "paused" ||
    status === "buffering" ||
    status === "loading" ||
    status === "ended";

  const handleControlsBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setHasFocusWithin(false);
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isControlInteraction(e.target as HTMLElement)) {
      return;
    }

    if (isCoarsePointer && !showControls) {
      setIsHovering(true);
      return;
    }

    togglePaused();
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isControlInteraction(e.target as HTMLElement)) {
      return;
    }

    onToggleFullscreen?.();
  };

  return (
    <PlayerContainer
      className={cn(
        "group aspect-auto! h-full w-full",
        !showControls && "cursor-none",
      )}
      data-idle={isIdle ? "true" : "false"}
      data-status={status}
      onMouseEnter={() => {
        setIsHovering(true);
      }}
      onMouseLeave={() => {
        setIsHovering(false);
      }}
      onMouseMove={() => {
        setIsHovering(true);
      }}
      onClick={handleClick}
      onDoubleClick={onToggleFullscreen ? handleDoubleClick : undefined}
    >
      {element === "video" ? (
        <>
          <Media
            as="video"
            autoPlay={false}
            className="size-full cursor-pointer object-contain"
            onContextMenu={
              !allowDownload ? (e) => e.preventDefault() : undefined
            }
          />
          <LoadingIndicator status={status} />
        </>
      ) : (
        <Media
          as="audio"
          autoPlay={false}
          className="hidden"
          onContextMenu={!allowDownload ? (e) => e.preventDefault() : undefined}
        />
      )}
      {element === "audio" && (
        <AudioArtwork
          playing={status === "playing"}
          loading={status === "loading" || status === "buffering"}
        />
      )}
      {status === "error" ? (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
          <div className="max-w-[560px]">
            <ViewerFileLoadError />
          </div>
        </div>
      ) : null}
      <ControlsContainer
        className={cn(
          "z-30 transition-opacity duration-300 ease-in-out",
          showControls ? "opacity-100" : "opacity-0",
        )}
        data-layout-type="controls-container"
        inert={!showControls}
        onFocus={() => {
          setHasFocusWithin(true);
        }}
        onBlur={handleControlsBlur}
      >
        <div className="pointer-events-auto absolute inset-x-0 bottom-0 z-40 flex flex-col bg-linear-to-t from-black/80 via-black/60 to-transparent pt-4 pb-4">
          <div className="px-4 pb-2">
            <div {...forwardSeekGuard}>
              <PreviewTimeline />
            </div>
          </div>
          <div className="flex items-center gap-2 px-4">
            <SkipBackwardControl />
            <PlaybackStateControl />
            <SkipForwardControl disabled={disableFastForward} />
            <VolumeGroupControl />
            <TimelineTimeDisplay />
            <div className="flex-1" />
            {element === "video" && allowDownload && onDownload && (
              <MediaControlButton
                busy={isDownloading}
                onClick={onDownload}
                icon={<Download className="size-4" />}
                tooltip={messages.download}
              />
            )}
            <PlaybackRateControl disabled={disablePlaybackSpeedChange} />
          </div>
        </div>
      </ControlsContainer>
    </PlayerContainer>
  );
}
