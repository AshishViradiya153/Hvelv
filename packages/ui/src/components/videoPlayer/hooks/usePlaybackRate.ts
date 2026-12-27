"use client";

import { useEffect, useRef } from "react";
import type { StateCreator } from "zustand";

import { off, on } from "../lib/domHelpers";
import { useGetStore, useMediaStore } from "../ui/mediaProvider";
import { type PlayerStore } from "./usePlayer";

export interface PlaybackRateStore {
  playbackRate: number;
  playbackRates: number[];
}

export function usePlaybackRateStates() {
  const store = useGetStore();
  const mediaRef = useMediaStore((state) => state.mediaRef);
  const canPlay = useMediaStore((state) => state.canPlay);

  const onPlaybackRateChangeRef = useRef<() => void>(() => {});
  useEffect(() => {
    onPlaybackRateChangeRef.current = () => {
      const media = mediaRef.current;
      if (!media) return;

      const rate = media.playbackRate;

      store.setState({
        playbackRate: rate === 0 ? 1 : rate,
      });
    };
  });

  useEffect(() => {
    if (!mediaRef.current) return;

    const media = mediaRef.current;
    const onPlaybackRateChange = () => onPlaybackRateChangeRef.current();

    if (canPlay) {
      onPlaybackRateChange();
    }

    on(media, "ratechange", onPlaybackRateChange);

    return () => {
      off(media, "ratechange", onPlaybackRateChange);
    };
  }, [mediaRef, canPlay]);
}

export const createPlaybackRateStore: StateCreator<
  PlaybackRateStore & PlayerStore,
  [],
  [],
  PlaybackRateStore
> = () => ({
  playbackRate: 1,
  playbackRates: [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2],
});

export function usePlaybackRate() {
  const mediaRef = useMediaStore((state) => state.mediaRef);

  function setPlaybackRate(playbackRate: number) {
    if (!mediaRef.current) return;

    const media = mediaRef.current;
    media.playbackRate = playbackRate;
  }

  return {
    setPlaybackRate,
  };
}
