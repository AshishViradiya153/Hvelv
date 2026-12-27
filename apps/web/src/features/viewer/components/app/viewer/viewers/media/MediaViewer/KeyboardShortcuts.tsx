import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";
import {
  useMediaStore,
  usePlayer,
  useSeek,
  useTimeline,
} from "@hvelv/ui/videoPlayer";

import { dispatchSeek, SKIP_SECONDS } from "./seekEvents";

/** Must render inside MediaProvider to reach player state. */
export function KeyboardShortcuts({
  disableFastForward = false,
  onToggleFullscreen,
}: {
  disableFastForward?: boolean | undefined;
  onToggleFullscreen?: (() => void) | undefined;
}) {
  const mediaRef = useMediaStore((state) => state.mediaRef);
  const duration = useMediaStore((state) => state.duration);
  const { seek } = useSeek();
  const { seek: seekTo } = useTimeline();
  const { togglePaused } = usePlayer();

  useKeyboardShortcut(" ", () => {
    togglePaused();
  });

  useKeyboardShortcut(["arrowleft", "j"], () => {
    seek(-SKIP_SECONDS);
    dispatchSeek(-SKIP_SECONDS);
  });

  useKeyboardShortcut(["arrowright", "l"], () => {
    if (!disableFastForward) {
      seek(SKIP_SECONDS);
      dispatchSeek(SKIP_SECONDS);
    }
  });

  useKeyboardShortcut(["home"], () => {
    seekTo(0);
  });

  useKeyboardShortcut(["end"], () => {
    if (!disableFastForward && duration > 0) {
      seekTo(duration);
    }
  });

  useKeyboardShortcut("arrowup", () => {
    if (mediaRef.current) {
      const newVolume = Math.min(1, mediaRef.current.volume + 0.1);
      mediaRef.current.volume = newVolume;
      if (newVolume > 0) {
        mediaRef.current.muted = false;
      }
    }
  });

  useKeyboardShortcut("arrowdown", () => {
    if (mediaRef.current) {
      const newVolume = Math.max(0, mediaRef.current.volume - 0.1);
      mediaRef.current.volume = newVolume;
      if (newVolume === 0) {
        mediaRef.current.muted = true;
      }
    }
  });

  useKeyboardShortcut(["m", "M"], () => {
    if (mediaRef.current) {
      mediaRef.current.muted = !mediaRef.current.muted;
    }
  });

  // Same container as the header button / double-click, or controls hide in fullscreen.
  useKeyboardShortcut(["f", "F"], () => {
    onToggleFullscreen?.();
  });

  return null;
}
