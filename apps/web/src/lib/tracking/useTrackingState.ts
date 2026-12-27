"use client";

import { useMediaStore } from "@hvelv/ui/videoPlayer";

import type { TrackingState } from "./useMediaTracking";

export function useTrackingState(): TrackingState {
  return {
    mediaRef: useMediaStore((state) => state.mediaRef),
    muted: useMediaStore((state) => state.muted),
    playbackRate: useMediaStore((state) => state.playbackRate),
    volume: useMediaStore((state) => state.volume),
  };
}
