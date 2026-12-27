"use client";

import { useEffect, type RefObject } from "react";

import { useZoom } from "@/features/viewer/components/app/hooks/nav/useZoom";
import { useCtrlWheelZoom } from "@/features/viewer/hooks/zoom/useCtrlWheelZoom";
import { useDragToPan } from "@/features/viewer/hooks/zoom/useDragToPan";

interface ZoomGesturesOptions {
  parentRef: RefObject<HTMLDivElement | null>;
  scrollContainer: HTMLDivElement | null;
  pageCount: number;
}

export function useZoomGestures({
  parentRef,
  scrollContainer,
  pageCount,
}: ZoomGesturesOptions) {
  const {
    zoom,
    setZoom,
    zoomRef,
    previousZoomRef,
    zoomIn,
    zoomOut,
    ZOOM_MIN,
    ZOOM_MAX,
    cmdKey,
  } = useZoom();

  useCtrlWheelZoom({
    containerRef: parentRef,
    zoomRef,
    setZoom,
    zoomMin: ZOOM_MIN,
    zoomMax: ZOOM_MAX,
    preserveScrollPosition: false,
    rebindKey: `${pageCount}`,
  });

  useDragToPan({
    containerRef: parentRef,
    zoom,
    zoomRef,
    minZoomToEnable: 1,
    rebindKey: pageCount ? "pages" : "empty",
  });

  useEffect(() => {
    if (!scrollContainer) return;

    const prevZoom = previousZoomRef.current;
    if (prevZoom !== zoom) {
      scrollContainer.scrollTop = scrollContainer.scrollTop * (zoom / prevZoom);
    }
    previousZoomRef.current = zoom;
  }, [zoom, scrollContainer, previousZoomRef]);

  return {
    zoom,
    zoomIn,
    zoomOut,
    ZOOM_MIN,
    ZOOM_MAX,
    cmdKey,
  };
}
