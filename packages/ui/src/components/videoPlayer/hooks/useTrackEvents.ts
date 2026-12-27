"use client";

import * as React from "react";

import { clamp } from "../lib/domHelpers";

interface TrackEventsProps<E extends HTMLElement> {
  readonly onPointerDown: (
    progress: number,
    event: React.PointerEvent<E>,
  ) => void;
  readonly onPointerMove: (
    progress: number,
    isPointerDown: boolean,
    event: React.PointerEvent<E>,
  ) => void;
  readonly onPointerOut?: ((event: React.PointerEvent<E>) => void) | undefined;
  readonly onPointerUp?: ((event: React.PointerEvent<E>) => void) | undefined;
  readonly orientation?: "horizontal" | "vertical" | undefined;
}

export function useTrackEvents<E extends HTMLElement>(
  props: TrackEventsProps<E>,
) {
  const {
    orientation = "horizontal",
    onPointerDown: handlePointerDown,
    onPointerMove: handlePointerMove,
    onPointerUp: handlePointerUp,
    onPointerOut: handlePointerOut,
  } = props;

  const getProgress = React.useCallback(
    (e: React.PointerEvent<E>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      let value: number;

      if (orientation === "vertical") {
        value = 1 - (e.clientY - rect.top) / e.currentTarget.offsetHeight;
      } else {
        value = (e.clientX - rect.left) / e.currentTarget.offsetWidth;
      }

      return clamp(value, 0, 1);
    },
    [orientation],
  );

  const onPointerDown = React.useCallback(
    (e: React.PointerEvent<E>) => {
      if (e.button !== 0) {
        return;
      }

      e.stopPropagation();
      e.preventDefault();

      e.currentTarget.setPointerCapture(e.pointerId);
      const value = getProgress(e);
      const progress = clamp(value, 0, 1);
      handlePointerDown(progress, e);
    },
    [handlePointerDown, getProgress],
  );

  const onPointerMove = React.useCallback(
    (e: React.PointerEvent<E>) => {
      e.stopPropagation();
      e.preventDefault();

      const value = getProgress(e);
      const progress = clamp(value, 0, 1);
      handlePointerMove(
        progress,
        e.currentTarget.hasPointerCapture(e.pointerId),
        e,
      );
    },
    [handlePointerMove, getProgress],
  );

  const onPointerUp = React.useCallback(
    (e: React.PointerEvent<E>) => {
      e.stopPropagation();
      e.preventDefault();

      e.currentTarget.releasePointerCapture(e.pointerId);
      handlePointerUp?.(e);
    },
    [handlePointerUp],
  );

  const onPointerOut = React.useCallback(
    (e: React.PointerEvent<E>) => {
      e.stopPropagation();
      e.preventDefault();
      handlePointerOut?.(e);
    },
    [handlePointerOut],
  );

  return { onPointerDown, onPointerMove, onPointerOut, onPointerUp };
}
