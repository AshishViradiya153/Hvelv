"use client";

import { useCallback, useEffect, useRef, type RefObject } from "react";

import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

type ScrollBehaviorOption = "auto" | "smooth";

interface ZoomPageNavigationOptions {
  parentRef: RefObject<HTMLDivElement | null>;
  scrollContainer: HTMLDivElement | null;
  isFullscreen: boolean;
  currentPageNumber: number;
  pageNumberRef: RefObject<number>;
  isFullscreenTransitionRef: RefObject<boolean>;
  maxPages: number;
}

export function useZoomPageNavigation({
  parentRef,
  scrollContainer,
  isFullscreen,
  currentPageNumber,
  pageNumberRef,
  isFullscreenTransitionRef,
  maxPages,
}: ZoomPageNavigationOptions) {
  const TOP_OFFSET_PX = 8;

  const pageScrollRefsRef = useRef<Map<number, HTMLElement>>(new Map());

  const setPageScrollRef = useCallback(
    (pageNumber: number, node: HTMLElement | null) => {
      if (node) {
        pageScrollRefsRef.current.set(pageNumber, node);
      } else {
        pageScrollRefsRef.current.delete(pageNumber);
      }
    },
    [],
  );

  const scrollToPageNumber = useCallback(
    (targetPageNumber: number, behavior: ScrollBehaviorOption = "smooth") => {
      const container = parentRef.current;
      if (!container) return;

      const pageEl =
        pageScrollRefsRef.current.get(targetPageNumber) ??
        container.querySelector<HTMLElement>(
          `[data-page-number="${targetPageNumber}"]`,
        );
      if (!pageEl) return;

      const containerRect = container.getBoundingClientRect();
      const pageRect = pageEl.getBoundingClientRect();
      const targetScrollTop =
        container.scrollTop +
        (pageRect.top - containerRect.top) -
        TOP_OFFSET_PX;

      container.scrollTo({
        top: Math.max(0, targetScrollTop),
        behavior,
      });
    },
    [parentRef],
  );

  useEffect(() => {
    if (!scrollContainer) return;

    isFullscreenTransitionRef.current = true;
    const targetPageNumber = pageNumberRef.current;

    const reflow = () => {
      scrollToPageNumber(targetPageNumber, "auto");
    };

    requestAnimationFrame(reflow);
    const t1 = window.setTimeout(reflow, 150);
    const t2 = window.setTimeout(() => {
      reflow();
      isFullscreenTransitionRef.current = false;
    }, 350);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      isFullscreenTransitionRef.current = false;
    };
  }, [
    isFullscreen,
    scrollToPageNumber,
    scrollContainer,
    pageNumberRef,
    isFullscreenTransitionRef,
  ]);

  const scrollToPosition = useCallback(
    (x: number, y: number) => {
      if (!scrollContainer) return;
      scrollContainer.scrollTo({
        top: Math.max(0, y),
        left: Math.max(0, x),
        behavior: "smooth",
      });
    },
    [scrollContainer],
  );

  const handlePreviousPage = useCallback(() => {
    if (currentPageNumber <= 1) return;
    scrollToPageNumber(currentPageNumber - 1, "smooth");
  }, [currentPageNumber, scrollToPageNumber]);

  const handleNextPage = useCallback(() => {
    if (currentPageNumber >= maxPages) return;
    scrollToPageNumber(currentPageNumber + 1, "smooth");
  }, [currentPageNumber, maxPages, scrollToPageNumber]);

  useKeyboardShortcut(["arrowleft", "arrowup"], () => handlePreviousPage(), {
    enabled: true,
  });
  useKeyboardShortcut(["arrowright", "arrowdown"], () => handleNextPage(), {
    enabled: true,
  });

  return {
    setPageScrollRef,
    scrollToPageNumber,
    scrollToPosition,
    handlePreviousPage,
    handleNextPage,
  };
}
