"use client";

import React from "react";
import type { StateCreator } from "zustand";

import { clamp, noop, off, on } from "../lib/domHelpers";
import { useGetStore, useMediaStore } from "../ui/mediaProvider";
import type { PlayerStore } from "./usePlayer";

export interface VolumeStore {
  hasAudio: boolean;
  muted: boolean;
  volume: number;
}

export function useVolumeStates() {
  const store = useGetStore();
  const mediaRef = useMediaStore((state) => state.mediaRef);

  React.useEffect(() => {
    if (!mediaRef.current) return noop;

    const media = mediaRef.current;

    const volumeHandler = () => {
      store.setState({
        muted: media.muted,
        volume: media.volume,
      });
    };

    on(media, "volumechange", volumeHandler);

    volumeHandler();

    return () => {
      off(media, "volumechange", volumeHandler);
    };
  }, [store, mediaRef]);
}

const BASE_RESET_VOLUME = 0.05;

export const createVolumeStore: StateCreator<
  PlayerStore & VolumeStore,
  [],
  [],
  VolumeStore
> = () => ({
  hasAudio: true,
  muted: false,
  volume: 1,
});

export function useVolume() {
  const mediaRef = useMediaStore((state) => state.mediaRef);

  function setVolume(volume: number, progress = 0, delta = 0) {
    if (!mediaRef.current) return;

    const value = typeof delta === "number" ? volume + delta : progress;

    if (Number.isNaN(value)) {
      return;
    }

    const clampedVolume = clamp(value, 0, 1);
    const muted = clampedVolume === 0;

    const media = mediaRef.current;
    media.volume = clampedVolume;
    media.muted = muted;
  }

  function toggleMute() {
    if (!mediaRef.current) return;

    const media = mediaRef.current;
    media.muted = !media.muted;
    if (!media.muted) {
      media.volume = media.volume === 0 ? BASE_RESET_VOLUME : media.volume;
    }
  }

  function setMuted(muted: boolean) {
    if (!mediaRef.current) return;

    const media = mediaRef.current;

    media.muted = muted;
    media.volume = muted ? BASE_RESET_VOLUME : media.volume;
  }

  return {
    setMuted,
    setVolume,
    toggleMute,
  };
}
