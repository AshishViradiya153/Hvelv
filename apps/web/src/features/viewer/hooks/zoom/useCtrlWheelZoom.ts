"use client";

import { useEffect } from "react";

function clampZoom(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export interface CtrlWheelZoomOptions {
  containerRef: React.RefObject<HTMLElement | null>;
  zoomRef: React.RefObject<number>;
  setZoom: (zoom: number) => void;
  zoomMin: number;
  zoomMax: number;
  preserveScrollPosition?: boolean | undefined;
  enabled?: boolean | undefined;
  rebindKey?: string | number | boolean | null | undefined;
}

export function useCtrlWheelZoom({
  containerRef,
  zoomRef,
  setZoom,
  zoomMin,
  zoomMax,
  preserveScrollPosition = true,
  enabled = true,
  rebindKey,
}: CtrlWheelZoomOptions) {
  useEffect(() => {
    if (!enabled) return;
    const el = containerRef.current;
    if (!el) return;

    // Coalesce bursts into one zoom application per frame (trackpad
    // wheels fire many events per gesture).
    let raf = 0;
    let pendingSteps = 0;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();

      pendingSteps += e.deltaY < 0 ? 1 : -1;
      if (raf !== 0) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const steps = pendingSteps;
        pendingSteps = 0;
        const nextZoom = clampZoom(
          zoomRef.current + steps * 0.04,
          zoomMin,
          zoomMax,
        );

        if (Math.abs(nextZoom - zoomRef.current) <= 0.001) return;

        const prevZoom = zoomRef.current;
        zoomRef.current = nextZoom;
        setZoom(nextZoom);

        if (preserveScrollPosition && prevZoom > 0) {
          el.scrollTop = el.scrollTop * (nextZoom / prevZoom);
          el.scrollLeft = el.scrollLeft * (nextZoom / prevZoom);
        }
      });
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      if (raf !== 0) cancelAnimationFrame(raf);
      el.removeEventListener("wheel", onWheel as EventListener);
    };
  }, [
    containerRef,
    zoomRef,
    setZoom,
    zoomMin,
    zoomMax,
    preserveScrollPosition,
    enabled,
    rebindKey,
  ]);
}
