"use client";

import React, { useCallback } from "react";
import type { StateCreator } from "zustand";

import { clamp, noop, off, on, toFixedNumber } from "../lib/domHelpers";
import { useGetStore, useMediaStore } from "../ui/mediaProvider";
import { useInterval } from "./useInterval";
import { MediaReadyState, type PlayerStore } from "./usePlayer";

export type BufferedRange = {
  end: number;
  start: number;
};

export interface TimelineStore {
  buffered: BufferedRange[];
  currentTime: number;
  duration: number;
  hoveringTime: number;
  isHovering: boolean;
  progress: number;
}

export const createTimelineStore: StateCreator<
  PlayerStore & TimelineStore,
  [],
  [],
  TimelineStore
> = () => ({
  buffered: [],
  currentTime: 0,
  duration: 0,
  hoveringTime: 0,
  isHovering: false,
  progress: 0,
});

export interface TimelineStatesProps {
  readonly updateDuration?: number | undefined;
}

export function useTimeline() {
  const store = useGetStore();
  const mediaRef = useMediaStore((state) => state.mediaRef);
  const duration = useMediaStore((state) => state.duration);

  const getTimeFromEvent = useCallback(
    (event: React.PointerEvent) => {
      const rect = event.currentTarget.getBoundingClientRect();
      const percentage = (event.clientX - rect.left) / rect.width;
      const clampedPercentage = Math.max(0, Math.min(1, percentage));
      return duration ? clampedPercentage * duration : 0;
    },
    [duration],
  );

  const seek = useCallback(
    (time: number) => {
      if (!mediaRef.current || !Number.isFinite(duration) || duration <= 0)
        return;

      const media = mediaRef.current;
      const actualSeekTime = clamp(time, 0, duration);

      store.setState({
        currentTime: actualSeekTime,
        progress: actualSeekTime / duration,
      });

      media.currentTime = actualSeekTime;
    },
    [mediaRef, duration, store],
  );

  const setHoveringTime = useCallback(
    (time: number) => {
      if (!Number.isFinite(store.getState().duration)) return;

      store.setState({
        hoveringTime: time,
      });
    },
    [store],
  );

  function setIsHovering(isHovering: boolean) {
    store.setState({ isHovering });
  }

  const processBufferedRanges = useCallback(
    (
      bufferedRanges: BufferedRange[],
      variant: "combined" | "default" | "from-zero" = "default",
    ): Array<{ startPercent: number; widthPercent: number }> => {
      if (!bufferedRanges.length || !duration) {
        return [];
      }

      let normalizedBuffered: BufferedRange[] = [];

      if (variant === "combined") {
        const combinedBuffered = bufferedRanges.reduce(
          (acc, range) => {
            acc.start = Math.min(acc.start, range.start);
            acc.end = Math.max(acc.end, range.end);
            return acc;
          },
          { end: 0, start: Infinity },
        );

        if (combinedBuffered.start !== Infinity) {
          normalizedBuffered = [
            {
              end: combinedBuffered.end,
              start: combinedBuffered.start,
            },
          ];
        }
      } else if (variant === "from-zero") {
        normalizedBuffered = bufferedRanges.map((range) => ({
          end: range.end,
          start: 0,
        }));
      } else {
        normalizedBuffered = bufferedRanges;
      }

      if (!normalizedBuffered.length) {
        return [];
      }

      return normalizedBuffered.map((range) => {
        const startPercent = (range.start / duration) * 100;
        const widthPercent = ((range.end - range.start) / duration) * 100;

        return { startPercent, widthPercent };
      });
    },
    [duration],
  );

  return {
    getTimeFromEvent,
    processBufferedRanges,
    seek,
    setHoveringTime,
    setIsHovering,
  };
}

export function useTimelineStates({
  updateDuration = 500,
}: TimelineStatesProps = {}) {
  const store = useGetStore();
  const mediaRef = useMediaStore((state) => state.mediaRef);
  const canPlay = useMediaStore((state) => state.canPlay);
  const readyState = useMediaStore((state) => state.readyState);

  const lastBufferWriteRef = React.useRef(0);
  const bufferThrottleMs = 500;

  const onTimeUpdate = () => {
    if (!mediaRef.current) return;

    if (readyState < MediaReadyState.HAVE_METADATA) return;

    const duration = store.getState().duration;
    if (!duration || !Number.isFinite(duration)) return;

    const currentTime = clamp(mediaRef.current.currentTime, 0, duration);
    const progress = toFixedNumber(currentTime / duration, 4);

    store.setState({
      currentTime,
      progress,
    });
  };

  const onDurationChange = () => {
    if (!mediaRef.current) return;

    const mediaDuration = mediaRef.current.duration;

    if (mediaDuration && Number.isFinite(mediaDuration)) {
      store.setState({ duration: mediaDuration });
    }
  };

  const onBuffer = () => {
    if (!mediaRef.current) return;
    const now = Date.now();
    if (now - lastBufferWriteRef.current < bufferThrottleMs) return;
    lastBufferWriteRef.current = now;
    const buffered = toBufferedRanges(mediaRef.current.buffered);
    if (!buffered.length) return;

    store.setState({ buffered });
  };

  const onTimeUpdateRef = React.useRef(onTimeUpdate);
  const onDurationChangeRef = React.useRef(onDurationChange);
  const onBufferRef = React.useRef(onBuffer);
  React.useEffect(() => {
    onTimeUpdateRef.current = onTimeUpdate;
    onDurationChangeRef.current = onDurationChange;
    onBufferRef.current = onBuffer;
  });

  useInterval(() => onTimeUpdateRef.current(), updateDuration);

  React.useEffect(() => {
    if (!mediaRef.current) return noop;

    const media = mediaRef.current;
    const handleTimeUpdate = () => onTimeUpdateRef.current();
    const handleDurationChange = () => onDurationChangeRef.current();
    const handleBuffer = () => onBufferRef.current();

    if (canPlay) {
      onTimeUpdateRef.current();
      handleDurationChange();
      handleBuffer();
    }

    on(media, "timeupdate", handleTimeUpdate);
    on(media, "durationchange", handleDurationChange);
    on(media, "progress", handleBuffer);
    on(media, "seeked", handleTimeUpdate);

    return () => {
      off(media, "timeupdate", handleTimeUpdate);
      off(media, "durationchange", handleDurationChange);
      off(media, "progress", handleBuffer);
      off(media, "seeked", handleTimeUpdate);
    };
  }, [mediaRef, canPlay]);
}

/** Flattens `video.buffered` into `{ start, end }[]`; a ranges object without start/end yields `[]`. */
export function toBufferedRanges(
  timeRanges: Pick<TimeRanges, "length"> & {
    start?: ((index: number) => number) | undefined;
    end?: ((index: number) => number) | undefined;
  },
): Array<{ start: number; end: number }> {
  if (
    typeof timeRanges.start === "function" &&
    typeof timeRanges.end === "function"
  ) {
    const ranges: Array<{ start: number; end: number }> = [];
    for (let i = 0; i < timeRanges.length; i++) {
      const start = timeRanges.start(i);
      const end = timeRanges.end(i);
      // Guard against invalid ranges some engines report mid-seek.
      if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
        ranges.push({ start, end });
      }
    }
    return ranges;
  }

  return [];
}
