"use client";

import * as React from "react";

import { useKeyboardShortcut } from "../hooks/useKeyboardShortcut";
import { cn } from "../lib/utils";
import {
  FastForward,
  Pause,
  Play,
  Repeat,
  Rewind,
  Volume1,
  Volume2,
  VolumeX,
} from "./icons";
import { SelectContent } from "./select";
import { Spinner } from "./spinner";
import {
  AudioArtwork,
  Duration,
  Elapsed,
  isControlInteraction,
  LoadingIndicator,
  Media,
  MediaControlButton,
  MediaProvider,
  MuteControl,
  PlaybackControl,
  PlaybackRateSelectGroup,
  SelectRoot as PlaybackRateSelectRoot,
  PlaybackRateSelectTrigger,
  PreviewTimeline,
  Remaining,
  resolvePlaybackUrl,
  SeekControl,
  useMediaStore,
  usePlaybackRateStates,
  usePlayer,
  usePlayerStates,
  useSeek,
  useTimeline,
  useTimelineStates,
  useVolumeStates,
  VolumeProgress,
  VolumeRoot,
  VolumeThumb,
  VolumeTrack,
} from "./videoPlayer";
import { ViewerDownloadBtn } from "./viewerDownloadBtn";
import { ViewerPreviewToolbar, ViewerToolbarSeparator } from "./viewerToolbar";
import { formatViewerFileName } from "./viewerToolbarZoom";

export type MediaPreviewElement = "audio" | "video";

export interface MediaViewerPreviewProps {
  readonly element: MediaPreviewElement;
  readonly src: string;
  readonly fileName?: string | undefined;
  readonly className?: string | undefined;
  readonly onClose?: (() => void) | undefined;
  readonly onDownload?: (() => void) | undefined;
}

const SKIP_SECONDS = 10;

function PlaybackToggle() {
  const status = useMediaStore((state) => state.status);
  return (
    <PlaybackControl asChild>
      <MediaControlButton
        round
        tooltip={
          status === "playing"
            ? "Pause"
            : status === "ended"
              ? "Replay"
              : status === "buffering"
                ? "Buffering"
                : "Play"
        }
        icon={
          status === "playing" ? (
            <Pause className="size-4" />
          ) : status === "ended" ? (
            <Repeat className="size-4" />
          ) : status === "buffering" ? (
            <Spinner className="size-4" />
          ) : (
            <Play className="size-4" />
          )
        }
      />
    </PlaybackControl>
  );
}

function SkipButton({ offset }: { offset: number }) {
  const forward = offset >= 0;
  return (
    <SeekControl offset={offset} asChild>
      <MediaControlButton
        tooltip={
          forward
            ? `Forward ${offset} seconds`
            : `Back ${Math.abs(offset)} seconds`
        }
        icon={
          forward ? (
            <FastForward className="size-4" />
          ) : (
            <Rewind className="size-4" />
          )
        }
      />
    </SeekControl>
  );
}

function PreviewTime() {
  const [showRemaining, setShowRemaining] = React.useState(false);
  const duration = useMediaStore((state) => state.duration);

  if (!duration || duration === 0) return null;

  return (
    <div className="flex items-center gap-1 text-xs font-medium whitespace-nowrap text-white">
      <Elapsed className="text-white tabular-nums" />
      <span className="text-white/60">/</span>
      <button
        type="button"
        aria-label={
          showRemaining ? "Show total duration" : "Show remaining time"
        }
        aria-pressed={showRemaining}
        className="cursor-pointer rounded bg-transparent p-0 text-white tabular-nums transition-colors hover:bg-white/10 hover:text-white focus-visible:bg-white/10 focus-visible:ring-white/20 focus-visible:outline-none active:scale-[0.97]"
        onClick={() => {
          setShowRemaining(!showRemaining);
        }}
      >
        {showRemaining ? (
          <Remaining className="text-xs font-medium text-white tabular-nums" />
        ) : (
          <Duration className="text-xs font-medium text-white tabular-nums" />
        )}
      </button>
    </div>
  );
}

function PreviewVolume() {
  const muted = useMediaStore((state) => state.muted);
  const volume = useMediaStore((state) => state.volume);

  const effectiveVolume = muted || volume === 0 ? 0 : volume;
  const VolumeIcon =
    effectiveVolume === 0 ? VolumeX : effectiveVolume < 0.5 ? Volume1 : Volume2;

  return (
    <div className="group/volume me-2 flex min-w-24 items-center gap-1.5 rounded-md pe-3 transition-all duration-300 ease-in-out hover:bg-white/10 focus-visible:bg-white/10 focus-visible:ring-white/20 max-sm:me-0 max-sm:min-w-0 max-sm:gap-0 max-sm:pe-0">
      <MuteControl asChild>
        <MediaControlButton
          tooltip={muted || volume === 0 ? "Unmute" : "Mute"}
          icon={<VolumeIcon className="size-4" />}
        />
      </MuteControl>
      <VolumeRoot
        className="relative h-1 grow cursor-crosshair rounded-md opacity-0 transition-opacity duration-300 ease-in-out group-focus-within/volume:opacity-100 group-hover/volume:opacity-100 max-sm:hidden"
        orientation="horizontal"
      >
        <VolumeTrack className="bg-white/30">
          <VolumeProgress className="bg-white" />
        </VolumeTrack>
        <VolumeThumb className="bg-white" />
      </VolumeRoot>
    </div>
  );
}

function PreviewRate() {
  return (
    <PlaybackRateSelectRoot>
      <PlaybackRateSelectTrigger
        className="border-none bg-transparent px-2 text-white shadow-none transition-colors hover:bg-white/10 hover:text-white focus-visible:bg-white/10 focus-visible:ring-white/20 active:scale-[0.97]"
        size="default"
      />
      <SelectContent className="dark:bg-accent min-w-24 backdrop-blur-md">
        <PlaybackRateSelectGroup className="tracking-wider" />
      </SelectContent>
    </PlaybackRateSelectRoot>
  );
}

function PreviewStates() {
  usePlayerStates();
  useTimelineStates();
  useVolumeStates();
  usePlaybackRateStates();
  return null;
}

// The preview lives inside a Sheet, so shortcuts register with `sheet: true`.
// No preventDefault: focused sliders and open menus already handle arrows natively.
function usePreviewShortcut(
  key: string | string[],
  callback: (event: KeyboardEvent) => void,
) {
  const latest = React.useRef(callback);
  React.useEffect(() => {
    latest.current = callback;
  }, [callback]);
  const handleKey = React.useCallback((event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null;
    if (
      target?.closest(
        'select, [role="slider"], [role="listbox"], [role="menu"], [role="option"]',
      )
    ) {
      return;
    }
    latest.current(event);
  }, []);
  useKeyboardShortcut(key, handleKey, { sheet: true });
}

function PreviewShortcuts() {
  const mediaRef = useMediaStore((state) => state.mediaRef);
  const duration = useMediaStore((state) => state.duration);
  const { seek } = useSeek();
  const { seek: seekTo } = useTimeline();
  const { togglePaused } = usePlayer();

  usePreviewShortcut(" ", () => {
    togglePaused();
  });
  usePreviewShortcut(["arrowleft", "j"], () => {
    seek(-SKIP_SECONDS);
  });
  usePreviewShortcut(["arrowright", "l"], () => {
    seek(SKIP_SECONDS);
  });
  usePreviewShortcut(["home"], () => {
    seekTo(0);
  });
  usePreviewShortcut(["end"], () => {
    if (duration > 0) seekTo(duration);
  });
  usePreviewShortcut("arrowup", () => {
    if (mediaRef.current) {
      const nextVolume = Math.min(1, mediaRef.current.volume + 0.1);
      mediaRef.current.volume = nextVolume;
      if (nextVolume > 0) mediaRef.current.muted = false;
    }
  });
  usePreviewShortcut("arrowdown", () => {
    if (mediaRef.current) {
      const nextVolume = Math.max(0, mediaRef.current.volume - 0.1);
      mediaRef.current.volume = nextVolume;
      if (nextVolume === 0) mediaRef.current.muted = true;
    }
  });
  usePreviewShortcut(["m", "M"], () => {
    if (mediaRef.current) mediaRef.current.muted = !mediaRef.current.muted;
  });

  return null;
}

function StopOnUnmount() {
  const mediaRef = useMediaStore((state) => state.mediaRef);
  React.useEffect(
    () => () => {
      mediaRef.current?.pause();
    },
    [mediaRef],
  );
  return null;
}

function PreviewPlayer({
  element,
  src,
  allowDownload,
}: {
  element: MediaPreviewElement;
  src: string;
  allowDownload: boolean;
}) {
  const status = useMediaStore((state) => state.status);
  const { togglePaused } = usePlayer();
  const isVideo = element === "video";

  const failed = status === "error" || src === "";
  const buffering = status === "loading" || status === "buffering";

  return (
    <div
      className="relative flex h-full w-full items-center justify-center"
      onClick={(event) => {
        if (isControlInteraction(event.target as HTMLElement)) return;
        togglePaused();
      }}
    >
      {isVideo ? (
        <Media
          as="video"
          src={src || undefined}
          autoPlay={false}
          preload="metadata"
          playsInline
          className="size-full cursor-pointer object-contain"
          onContextMenu={!allowDownload ? (e) => e.preventDefault() : undefined}
        />
      ) : (
        <>
          <Media
            as="audio"
            src={src || undefined}
            autoPlay={false}
            preload="metadata"
            className="hidden"
            onContextMenu={
              !allowDownload ? (e) => e.preventDefault() : undefined
            }
          />
          <AudioArtwork playing={status === "playing"} loading={buffering} />
        </>
      )}
      {buffering && !failed ? <LoadingIndicator status={status} /> : null}
      {failed ? (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black p-6 text-center">
          <div className="space-y-2">
            <div className="font-medium text-white">
              {isVideo ? "Unable to display video" : "Unable to display audio"}
            </div>
            <div className="text-sm text-white/60">
              The file could not be loaded.
            </div>
          </div>
        </div>
      ) : null}
      {!failed ? (
        <div
          data-layout-type="controls-container"
          className="pointer-events-auto absolute inset-x-0 bottom-0 z-30 flex flex-col bg-linear-to-t from-black/80 via-black/60 to-transparent pt-4 pb-4"
        >
          <div className="px-4 pb-2">
            <PreviewTimeline />
          </div>
          <div className="flex items-center gap-2 px-4">
            <SkipButton offset={-SKIP_SECONDS} />
            <PlaybackToggle />
            <SkipButton offset={SKIP_SECONDS} />
            <PreviewVolume />
            <PreviewTime />
            <div className="flex-1" />
            <PreviewRate />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function MediaViewerSurface({
  className,
  element,
  fileName,
  onClose,
  onDownload,
  src,
}: {
  className?: string | undefined;
  element: MediaPreviewElement;
  fileName: string;
  onClose?: (() => void) | undefined;
  onDownload?: (() => void) | undefined;
  src: string;
}) {
  const playbackSrc = React.useMemo(() => resolvePlaybackUrl(src), [src]);

  return (
    <div
      data-slot={element === "video" ? "video-viewer" : "audio-viewer"}
      className={cn(
        "bg-background flex h-full min-h-0 w-full flex-col overflow-hidden",
        className,
      )}
    >
      <ViewerPreviewToolbar
        fileName={fileName}
        srLabel={element === "video" ? "Video preview" : "Audio preview"}
        onClose={onClose}
      >
        {onDownload ? (
          <>
            <ViewerToolbarSeparator />
            <ViewerDownloadBtn onClick={onDownload} />
          </>
        ) : null}
      </ViewerPreviewToolbar>
      <div className="relative min-h-0 flex-1 bg-black">
        <MediaProvider>
          <PreviewStates />
          <PreviewShortcuts />
          <StopOnUnmount />
          <PreviewPlayer
            element={element}
            src={playbackSrc ?? ""}
            allowDownload={Boolean(onDownload)}
          />
        </MediaProvider>
      </div>
    </div>
  );
}

export function MediaViewerPreview({
  element,
  className,
  fileName,
  onClose,
  onDownload,
  src,
}: MediaViewerPreviewProps) {
  const displayFileName = React.useMemo(
    () =>
      formatViewerFileName(
        fileName,
        src,
        element === "video" ? "video.mp4" : "audio.mp3",
      ),
    [element, fileName, src],
  );

  if (!src.trim()) {
    return (
      <div className={cn("flex h-full min-h-0 flex-col", className)}>
        <div className="bg-muted/30 text-muted-foreground flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm">
          <div className="text-foreground font-medium">
            {element === "video"
              ? "No video file available"
              : "No audio file available"}
          </div>
        </div>
      </div>
    );
  }

  return (
    <MediaViewerSurface
      key={src}
      className={className}
      element={element}
      fileName={displayFileName}
      onClose={onClose}
      onDownload={onDownload}
      src={src}
    />
  );
}

export function AudioViewerPreview(
  props: Omit<MediaViewerPreviewProps, "element">,
) {
  return <MediaViewerPreview element="audio" {...props} />;
}

export function VideoViewerPreview(
  props: Omit<MediaViewerPreviewProps, "element">,
) {
  return <MediaViewerPreview element="video" {...props} />;
}
