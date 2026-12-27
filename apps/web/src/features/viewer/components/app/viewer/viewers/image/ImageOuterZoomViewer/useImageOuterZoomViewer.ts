"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useScreenFencing } from "@/features/viewer/components/app/_hooks/useScreenFencing";
import { useZoom } from "@/features/viewer/components/app/hooks/nav/useZoom";
import { useCtrlWheelZoom } from "@/features/viewer/hooks/zoom/useCtrlWheelZoom";
import { useDragToPan } from "@/features/viewer/hooks/zoom/useDragToPan";
import { useFullscreen } from "@/features/viewer/hooks/zoom/useFullscreen";
import { usePageViewTracking } from "@/lib/tracking/usePageViewTracking";

interface ImageOuterZoomViewerOptions {
  file: string;
  linkId: string;
  guards: boolean;
  documentId?: string | undefined;
  viewId?: string | undefined;
  dataRoomId?: string | undefined;
  isPreview: boolean;
  versionNumber?: number | undefined;
  ready: boolean;
}

export function useImageOuterZoomViewer({
  file,
  linkId,
  guards,
  documentId,
  viewId,
  dataRoomId,
  isPreview,
  versionNumber,
  ready,
}: ImageOuterZoomViewerOptions) {
  const {
    zoom,
    setZoom,
    zoomRef,
    zoomIn,
    zoomOut,
    ZOOM_MIN,
    ZOOM_MAX,
    cmdKey,
  } = useZoom({ defaultZoom: 1, minZoom: 0.5, maxZoom: 3 });

  const fullscreenRef = useRef<HTMLDivElement>(null);
  const { isFullscreen, toggleFullscreen, fullscreenBlocked } =
    useFullscreen(fullscreenRef);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scrollContainer, setScrollContainer] = useState<HTMLDivElement | null>(
    null,
  );
  const setContainerNode = useCallback((node: HTMLDivElement | null) => {
    containerRef.current = node;
    setScrollContainer((prev) => (prev === node ? prev : node));
  }, []);
  const [viewportSize, setViewportSize] = useState({
    width: 1024,
    height: 800,
  });

  const { blur, blocked } = useScreenFencing(guards);

  const { updateActivity, isInactive, inactiveSince } = usePageViewTracking(
    {
      linkId,
      documentId,
      viewId,
      dataRoomId,
      versionNumber,
      isPreview,
      enabled: ready,
    },
    1,
    1,
  );

  useEffect(() => {
    const updateSize = () => {
      const next = containerRef.current
        ? {
            width: containerRef.current.clientWidth || window.innerWidth,
            height:
              containerRef.current.clientHeight ||
              Math.max(400, window.innerHeight - 80),
          }
        : {
            width: window.innerWidth,
            height: Math.max(400, window.innerHeight - 80),
          };
      setViewportSize((prev) =>
        prev.width === next.width && prev.height === next.height ? prev : next,
      );
    };

    updateSize();
    window.addEventListener("resize", updateSize);

    const observer = new ResizeObserver(() => {
      updateSize();
    });
    const el = scrollContainer ?? containerRef.current;
    if (el) observer.observe(el);

    return () => {
      window.removeEventListener("resize", updateSize);
      observer.disconnect();
    };
  }, [file, scrollContainer]);

  // Activity signals are owned centrally by useViewerIdle (document level).

  useCtrlWheelZoom({
    containerRef,
    zoomRef,
    setZoom,
    zoomMin: ZOOM_MIN,
    zoomMax: ZOOM_MAX,
    rebindKey: `${file}`,
  });

  useDragToPan({
    containerRef,
    zoom,
    zoomRef,
    minZoomToEnable: 1,
    rebindKey: file ? "image" : "empty",
  });

  return {
    zoom,
    zoomIn,
    zoomOut,
    ZOOM_MIN,
    ZOOM_MAX,
    cmdKey,
    fullscreenRef,
    isFullscreen,
    toggleFullscreen,
    fullscreenBlocked,
    setContainerNode,
    viewportSize,
    blur,
    blocked,
    updateActivity,
    isInactive,
    inactiveSince,
  };
}
