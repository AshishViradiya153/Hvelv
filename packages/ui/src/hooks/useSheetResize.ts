"use client";

import * as React from "react";

const VIEWPORT_INSET = 8;

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect;

type SheetResizeSide = "left" | "right";

type SheetResizeOptions = {
  side?: SheetResizeSide | undefined;
  storageKey?: string | undefined;
  defaultWidth?: number | undefined;
  minWidth?: number | undefined;
  maxWidth?: number | undefined;
};

function readStoredWidth(storageKey: string) {
  try {
    const stored = localStorage.getItem(storageKey);
    if (!stored) return null;
    const parsed = Number(stored);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function getViewportMaxWidth(maxWidth?: number) {
  if (maxWidth !== undefined) return maxWidth;
  return typeof window !== "undefined"
    ? window.innerWidth - VIEWPORT_INSET
    : 1200;
}

export function useSheetResize({
  side = "right",
  storageKey,
  defaultWidth = 1200,
  minWidth = 420,
  maxWidth,
}: SheetResizeOptions = {}) {
  const clampWidth = React.useCallback(
    (value: number) => {
      const max = getViewportMaxWidth(maxWidth);
      return Math.min(max, Math.max(minWidth, value));
    },
    [maxWidth, minWidth],
  );

  const [width, setWidth] = React.useState(() => clampWidth(defaultWidth));
  const [isResizing, setIsResizing] = React.useState(false);
  const widthRef = React.useRef(width);
  const isResizingRef = React.useRef(false);
  const resizeRef = React.useRef<{ startX: number; startWidth: number } | null>(
    null,
  );

  React.useEffect(() => {
    widthRef.current = width;
  }, [width]);

  useIsomorphicLayoutEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const stored = storageKey ? readStoredWidth(storageKey) : null;
      setWidth(clampWidth(stored ?? defaultWidth));
    });
    return () => window.cancelAnimationFrame(frame);
  }, [storageKey, clampWidth, defaultWidth]);

  React.useEffect(() => {
    const onResize = () => {
      setWidth((current) => clampWidth(current));
    };

    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [clampWidth]);

  const persistWidth = React.useCallback(
    (nextWidth: number) => {
      if (!storageKey) return;

      try {
        localStorage.setItem(storageKey, String(nextWidth));
      } catch {
        // Ignore storage failures.
      }
    },
    [storageKey],
  );

  const stopResize = React.useCallback(
    (nextWidth: number) => {
      isResizingRef.current = false;
      resizeRef.current = null;
      setIsResizing(false);
      persistWidth(nextWidth);
    },
    [persistWidth],
  );

  const onResizePointerDown = React.useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      event.preventDefault();

      isResizingRef.current = true;
      resizeRef.current = {
        startX: event.clientX,
        startWidth: width,
      };
      setIsResizing(true);
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    [width],
  );

  const onResizePointerMove = React.useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      const start = resizeRef.current;
      if (!isResizingRef.current || !start) return;

      const delta =
        side === "right"
          ? start.startX - event.clientX
          : event.clientX - start.startX;

      const nextWidth = clampWidth(start.startWidth + delta);
      widthRef.current = nextWidth;
      setWidth(nextWidth);
    },
    [clampWidth, side],
  );

  const endResize = React.useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      if (!isResizingRef.current) return;

      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }

      stopResize(widthRef.current);
    },
    [stopResize],
  );

  const handleProps = React.useMemo(
    () => ({
      onPointerDown: onResizePointerDown,
      onPointerMove: onResizePointerMove,
      onPointerUp: endResize,
      onPointerCancel: endResize,
      onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
        const step = event.shiftKey ? 64 : 16;
        const increase = side === "right" ? "ArrowLeft" : "ArrowRight";
        const decrease = side === "right" ? "ArrowRight" : "ArrowLeft";
        const apply = (next: number) => {
          const clamped = clampWidth(next);
          widthRef.current = clamped;
          setWidth(clamped);
          persistWidth(clamped);
        };
        if (event.key === increase) {
          event.preventDefault();
          apply(widthRef.current + step);
        } else if (event.key === decrease) {
          event.preventDefault();
          apply(widthRef.current - step);
        } else if (event.key === "Home") {
          event.preventDefault();
          apply(minWidth);
        } else if (event.key === "End") {
          event.preventDefault();
          apply(getViewportMaxWidth(maxWidth));
        }
      },
    }),
    [
      clampWidth,
      endResize,
      maxWidth,
      minWidth,
      onResizePointerDown,
      onResizePointerMove,
      persistWidth,
      side,
    ],
  );

  const contentProps = React.useMemo(
    () => ({
      onPointerDownOutside: (event: { preventDefault: () => void }) => {
        if (isResizingRef.current) event.preventDefault();
      },
      onInteractOutside: (event: { preventDefault: () => void }) => {
        if (isResizingRef.current) event.preventDefault();
      },
    }),
    [],
  );

  const contentStyle = React.useMemo(
    () => ({
      width: `${width}px`,
      maxWidth: "none",
    }),
    [width],
  );

  return {
    width,
    isResizing,
    minWidth,
    maxWidth: getViewportMaxWidth(maxWidth),
    contentStyle,
    handleProps,
    contentProps,
  };
}
