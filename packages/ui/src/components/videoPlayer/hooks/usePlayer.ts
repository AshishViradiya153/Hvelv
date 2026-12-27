"use client";

import React from "react";
import type { StateCreator } from "zustand";

import { noop, off, on } from "../lib/domHelpers";
import { useGetStore, useMediaStore } from "../ui/mediaProvider";

export type MediaStatus =
  | "buffering"
  | "canplay"
  | "canplaythrough"
  | "ended"
  | "error"
  | "init"
  | "loading"
  | "paused"
  | "playing"
  | "stopped";

export const MediaReadyState = {
  HAVE_CURRENT_DATA: 2,
  HAVE_ENOUGH_DATA: 4,
  HAVE_FUTURE_DATA: 3,
  HAVE_METADATA: 1,
  HAVE_NOTHING: 0,
} as const;

export type MediaReadyState =
  (typeof MediaReadyState)[keyof typeof MediaReadyState];

export interface PlayerStore {
  canPlay: boolean;
  mediaRef: React.RefObject<HTMLMediaElement | null>;
  readyState: MediaReadyState;
  setMediaRef: (mediaRef: React.RefObject<HTMLMediaElement | null>) => void;
  status: MediaStatus;
}

export const createPlayerStore: StateCreator<
  PlayerStore,
  [],
  [],
  PlayerStore
> = (set) => ({
  canPlay: false,
  mediaRef: { current: null },
  readyState: MediaReadyState.HAVE_NOTHING,
  setMediaRef: (mediaRef: React.RefObject<HTMLMediaElement | null>) =>
    set({ mediaRef }),
  status: "init",
});

export function usePlayer() {
  const store = useGetStore();

  function play() {
    const media = store.getState().mediaRef.current;
    if (!media) return;

    media.play().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "AbortError") return;
      console.error("Error playing media", error);
      store.setState({
        status: "error",
      });
    });
  }

  function pause() {
    const media = store.getState().mediaRef.current;
    if (!media) return;

    media.pause();
  }

  function togglePaused() {
    const media = store.getState().mediaRef.current;
    if (!media) return;

    if (media.paused || media.ended) {
      if (media.ended) {
        media.currentTime = 0;
      }
      play();
    } else {
      pause();
    }
  }

  return {
    pause,
    play,
    togglePaused,
  };
}

export function usePlayerStates() {
  const store = useGetStore();
  const mediaRef = useMediaStore((state) => state.mediaRef);

  React.useEffect(() => {
    if (!mediaRef.current) return noop;

    const media = mediaRef.current;

    const setInitialState = () => {
      const status: MediaStatus = media.paused ? "paused" : "playing";

      store.setState({
        canPlay: media.readyState >= MediaReadyState.HAVE_FUTURE_DATA,
        readyState: media.readyState as MediaReadyState,
        status,
      });
    };

    const pauseHandler = () => {
      store.setState({
        status: "paused",
      });
    };

    const playHandler = () => {
      store.setState({
        status: "playing",
      });
    };

    const endedHandler = () => {
      // Looping fires `ended` too; ignore it so the UI never shows an ended state.
      if (media.loop) {
        return;
      }
      store.setState({
        status: "ended",
      });
    };

    const loadStartHandler = () => {
      store.setState({
        status: "loading",
      });
    };

    const loadedMetadataHandler = () => {
      store.setState({
        readyState: media.readyState as MediaReadyState,
      });
    };

    const loadedDataHandler = () => {
      store.setState({
        canPlay: media.readyState >= MediaReadyState.HAVE_FUTURE_DATA,
        readyState: media.readyState as MediaReadyState,
      });
    };

    const canPlayHandler = () => {
      store.setState({
        canPlay: true,
        readyState: media.readyState as MediaReadyState,
        status: media.paused ? "paused" : "playing",
      });
    };

    const canPlayThroughHandler = () => {
      store.setState({
        canPlay: true,
        readyState: media.readyState as MediaReadyState,
        status: media.paused ? "paused" : "playing",
      });
    };

    const readyStateChangeHandler = () => {
      const readyState = media.readyState as MediaReadyState;

      store.setState({
        canPlay: readyState >= MediaReadyState.HAVE_FUTURE_DATA,
        readyState,
      });
    };

    const waitingHandler = () => {
      store.setState({ status: "buffering" });
    };

    const stalledHandler = () => {
      store.setState({ status: "buffering" });
    };

    const errorHandler = () => {
      store.setState({
        status: "error",
      });
    };

    on(media, "loadstart", loadStartHandler);
    on(media, "loadedmetadata", loadedMetadataHandler);
    on(media, "loadeddata", loadedDataHandler);
    on(media, "canplay", canPlayHandler);
    on(media, "canplaythrough", canPlayThroughHandler);
    on(media, "readystatechange", readyStateChangeHandler);
    on(media, "play", playHandler);
    on(media, "playing", playHandler);
    on(media, "pause", pauseHandler);
    on(media, "ended", endedHandler);
    on(media, "waiting", waitingHandler);
    on(media, "stalled", stalledHandler);
    on(media, "error", errorHandler);

    setInitialState();

    return () => {
      off(media, "loadstart", loadStartHandler);
      off(media, "loadedmetadata", loadedMetadataHandler);
      off(media, "loadeddata", loadedDataHandler);
      off(media, "canplay", canPlayHandler);
      off(media, "canplaythrough", canPlayThroughHandler);
      off(media, "readystatechange", readyStateChangeHandler);
      off(media, "play", playHandler);
      off(media, "playing", playHandler);
      off(media, "pause", pauseHandler);
      off(media, "ended", endedHandler);
      off(media, "waiting", waitingHandler);
      off(media, "stalled", stalledHandler);
      off(media, "error", errorHandler);
    };
  }, [store, mediaRef]);
}
