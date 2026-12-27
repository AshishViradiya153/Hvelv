"use client";

import { useRef, type KeyboardEvent, type PointerEvent } from "react";

import { useGetStore } from "@hvelv/ui/videoPlayer";

function isForwardKey(key: string): boolean {
  return (
    key === "ArrowRight" ||
    key === "ArrowUp" ||
    key === "End" ||
    key === "PageUp"
  );
}

/** Blocks forward seeks (click, drag, keys) on the timeline but keeps rewind.
 *  Spread on the wrapper: capture handlers run before the slider's own. */
export function useForwardSeekGuard(enabled: boolean) {
  const store = useGetStore();
  // Furthest position the current drag may reach: the playhead at drag start.
  const dragCeilingRef = useRef<number | null>(null);

  const block = (event: {
    preventDefault: () => void;
    stopPropagation: () => void;
  }) => {
    event.preventDefault();
    event.stopPropagation();
  };

  const timeAt = (event: PointerEvent<HTMLDivElement>): number | null => {
    const { duration } = store.getState();
    if (!duration) return null;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const ratio = (event.clientX - rect.left) / rect.width;
    return Math.max(0, Math.min(1, ratio)) * duration;
  };

  if (!enabled) return {};

  return {
    onPointerDownCapture: (event: PointerEvent<HTMLDivElement>) => {
      const target = timeAt(event);
      if (target === null) return;
      const currentTime = store.getState().currentTime;
      if (target > currentTime) {
        block(event);
        return;
      }
      dragCeilingRef.current = currentTime;
    },
    onPointerMoveCapture: (event: PointerEvent<HTMLDivElement>) => {
      const ceiling = dragCeilingRef.current;
      if (ceiling === null) return;
      const target = timeAt(event);
      if (target !== null && target > ceiling) block(event);
    },
    onPointerUpCapture: () => {
      dragCeilingRef.current = null;
    },
    onPointerCancelCapture: () => {
      dragCeilingRef.current = null;
    },
    onKeyDownCapture: (event: KeyboardEvent<HTMLDivElement>) => {
      if (isForwardKey(event.key)) block(event);
    },
  };
}
