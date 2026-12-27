"use client";

import { useEffect, useRef } from "react";

interface DragToPanOptions {
  containerRef: React.RefObject<HTMLElement | null>;
  zoom: number;
  zoomRef: React.RefObject<number>;
  minZoomToEnable?: number | undefined;
  /** Prefer a primitive - arrays/objects are fresh every render. */
  rebindKey?: string | number | boolean | null | undefined;
}

export function useDragToPan({
  containerRef,
  zoomRef,
  minZoomToEnable = 1,
  rebindKey,
}: DragToPanOptions) {
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef<{
    x: number;
    y: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const lastMousePosRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const isScrollable = (): boolean => {
      return (
        el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight
      );
    };

    const handleMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;

      if (zoomRef.current <= minZoomToEnable) return;

      if (!isScrollable()) return;

      e.preventDefault();
      e.stopPropagation();

      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }

      isDraggingRef.current = true;
      dragStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        scrollLeft: el.scrollLeft,
        scrollTop: el.scrollTop,
      };
      lastMousePosRef.current = { x: e.clientX, y: e.clientY };

      document.body.style.userSelect = "none";
      document.body.style.cursor = "grabbing";
      el.style.cursor = "grabbing";
    };

    const updateScroll = () => {
      if (
        !isDraggingRef.current ||
        !dragStartRef.current ||
        !lastMousePosRef.current
      ) {
        rafIdRef.current = null;
        return;
      }

      const currentEl = containerRef.current;
      if (!currentEl) {
        rafIdRef.current = null;
        return;
      }

      const deltaX = dragStartRef.current.x - lastMousePosRef.current.x;
      const deltaY = dragStartRef.current.y - lastMousePosRef.current.y;

      currentEl.scrollLeft = dragStartRef.current.scrollLeft + deltaX;
      currentEl.scrollTop = dragStartRef.current.scrollTop + deltaY;

      rafIdRef.current = null;
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!isDraggingRef.current || !dragStartRef.current) return;

      e.preventDefault();
      e.stopPropagation();

      lastMousePosRef.current = { x: e.clientX, y: e.clientY };

      if (rafIdRef.current === null) {
        rafIdRef.current = requestAnimationFrame(updateScroll);
      }
    };

    const handleMouseUp = () => {
      if (!isDraggingRef.current) return;

      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }

      isDraggingRef.current = false;
      dragStartRef.current = null;
      lastMousePosRef.current = null;

      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      el.style.cursor = "";
    };

    const handleContextMenu = (e: MouseEvent) => {
      if (isDraggingRef.current) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    const updateCursor = () => {
      if (zoomRef.current <= minZoomToEnable) {
        el.style.cursor = "";
        return;
      }

      const hasScroll =
        el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight;

      if (hasScroll && !isDraggingRef.current) {
        el.style.cursor = "grab";
      } else if (!hasScroll) {
        el.style.cursor = "";
      }
    };

    el.addEventListener("mousedown", handleMouseDown, {
      passive: false,
    });
    document.addEventListener("mousemove", handleMouseMove, {
      passive: false,
    });
    document.addEventListener("mouseup", handleMouseUp);
    el.addEventListener("contextmenu", handleContextMenu);

    updateCursor();

    const resizeObserver = new ResizeObserver(updateCursor);
    resizeObserver.observe(el);
    const mutationObserver = new MutationObserver(updateCursor);
    mutationObserver.observe(el, { childList: true, subtree: true });
    el.addEventListener("mouseenter", updateCursor);

    return () => {
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      el.removeEventListener("mouseenter", updateCursor);

      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }

      el.removeEventListener("mousedown", handleMouseDown);
      el.removeEventListener("contextmenu", handleContextMenu);
      el.style.cursor = "";
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);

      document.body.style.userSelect = "";
      document.body.style.cursor = "";

      isDraggingRef.current = false;
      dragStartRef.current = null;
      lastMousePosRef.current = null;
    };
  }, [containerRef, zoomRef, minZoomToEnable, rebindKey]);
}
