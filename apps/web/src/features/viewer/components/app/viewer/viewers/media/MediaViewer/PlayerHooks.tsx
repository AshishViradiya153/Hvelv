import { useEffect } from "react";

import {
  useMediaStore,
  usePlaybackRateStates,
  usePlayer,
  usePlayerStates,
  useTimelineStates,
  useVolumeStates,
} from "@hvelv/ui/videoPlayer";

export function PlayerHooks({
  pauseWhenMuted = false,
}: {
  pauseWhenMuted?: boolean | undefined;
}) {
  const mediaRef = useMediaStore((state) => state.mediaRef);
  const { togglePaused } = usePlayer();
  const status = useMediaStore((state) => state.status);

  usePlayerStates();
  useTimelineStates();
  useVolumeStates();
  usePlaybackRateStates();

  useEffect(() => {
    if (!pauseWhenMuted || !mediaRef.current) return;

    const mediaElement = mediaRef.current;

    const handleVolumeChange = () => {
      if (mediaElement.muted && status === "playing") {
        togglePaused();
      }
    };

    mediaElement.addEventListener("volumechange", handleVolumeChange);

    return () => {
      mediaElement.removeEventListener("volumechange", handleVolumeChange);
    };
  }, [pauseWhenMuted, mediaRef, status, togglePaused]);

  return null;
}
