"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useMediaQuery } from "@hvelv/ui/hooks/useMediaQuery";

import { useScreenFencing } from "@/features/viewer/components/app/_hooks/useScreenFencing";
import { useViewerNavbar } from "@/features/viewer/components/app/hooks/nav/useViewerNavbar";
import { useZoom } from "@/features/viewer/components/app/hooks/nav/useZoom";
import { useCtrlWheelZoom } from "@/features/viewer/hooks/zoom/useCtrlWheelZoom";
import { useDragToPan } from "@/features/viewer/hooks/zoom/useDragToPan";
import { useFullscreen } from "@/features/viewer/hooks/zoom/useFullscreen";

const LARGE_SCREEN_QUERY = "(min-width: 768px)";

interface SingleViewportOptions {
  linkId: string;
  domain?: string | null | undefined;
  domainKey?: string | null | undefined;
  dataRoomId?: string | undefined;
  guards?: boolean | undefined;
  pagesLength: number;
  isPreview?: boolean | undefined;
}

export function useSingleViewport({
  linkId,
  domain,
  domainKey,
  dataRoomId,
  guards = false,
  pagesLength,
  isPreview = false,
}: SingleViewportOptions) {
  const navbar = useViewerNavbar({
    linkId,
    domain,
    domainKey,
    dataRoomId,
    isPreview,
    includeAskQuestion: false,
  });
  const { messages } = navbar;

  const {
    zoom,
    setZoom,
    zoomRef,
    zoomIn,
    zoomOut,
    ZOOM_MIN,
    ZOOM_MAX,
    cmdKey,
  } = useZoom({ defaultZoom: 0.9, minZoom: 0.5, maxZoom: 3 });

  const isLargeScreen = useMediaQuery(LARGE_SCREEN_QUERY);

  const fullscreenRef = useRef<HTMLDivElement>(null);
  const { isFullscreen, toggleFullscreen } = useFullscreen(fullscreenRef);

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

  useEffect(() => {
    const updateSize = () => {
      const el = containerRef.current;
      const width = el
        ? el.clientWidth || window.innerWidth
        : window.innerWidth;
      const height = el
        ? el.clientHeight || Math.max(400, window.innerHeight - 80)
        : Math.max(400, window.innerHeight - 80);
      setViewportSize((prev) =>
        prev.width === width && prev.height === height
          ? prev
          : { width, height },
      );
    };

    updateSize();

    const observer = new ResizeObserver(() => {
      updateSize();
    });
    const el = containerRef.current;
    if (el) observer.observe(el);

    return () => {
      observer.disconnect();
    };
  }, [scrollContainer]);

  useCtrlWheelZoom({
    containerRef,
    zoomRef,
    setZoom,
    zoomMin: ZOOM_MIN,
    zoomMax: ZOOM_MAX,
    rebindKey: `${pagesLength}`,
  });

  useDragToPan({
    containerRef,
    zoom,
    zoomRef,
    minZoomToEnable: 1,
    rebindKey: pagesLength > 0 ? "pages" : "empty",
  });

  return {
    navbar,
    messages,
    zoom,
    setZoom,
    zoomRef,
    zoomIn,
    zoomOut,
    ZOOM_MIN,
    ZOOM_MAX,
    cmdKey,
    isLargeScreen,
    fullscreenRef,
    isFullscreen,
    toggleFullscreen,
    containerRef,
    scrollContainer,
    setContainerNode,
    viewportSize,
    blur,
    blocked,
  };
}
