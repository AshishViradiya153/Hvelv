"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import type { PdfViewerPage } from "@/features/viewer/components/app/viewer/viewers/pdf/PdfOuterZoomViewer/types";
import {
  toPageImageEntries,
  usePreloadPageImages,
} from "@/features/viewer/hooks/load/usePreloadPageImages";
import { useVisiblePageViewTracking } from "@/lib/tracking/useVisiblePageViewTracking";

interface ZoomPageOptions {
  pages: PdfViewerPage[];
  pagesMap: Map<number, PdfViewerPage>;
  pdfPageCount: number;
  scrollContainer: HTMLDivElement | null;
  viewId?: string | undefined;
  isPreview?: boolean | undefined;
  documentId?: string | undefined;
  linkId: string;
  dataRoomId?: string | undefined;
  versionNumber?: number | undefined;
  ready: boolean;
}

export function useZoomPage({
  pages,
  pagesMap,
  pdfPageCount,
  scrollContainer,
  viewId,
  isPreview,
  documentId,
  linkId,
  dataRoomId,
  versionNumber,
  ready,
}: ZoomPageOptions) {
  const [currentPageNumber, setCurrentPageNumber] = useState<number>(1);
  const pageNumberRef = useRef<number>(currentPageNumber);
  const isFullscreenTransitionRef = useRef(false);

  useEffect(() => {
    pageNumberRef.current = currentPageNumber;
  }, [currentPageNumber]);

  const pageImageEntries = useMemo(() => toPageImageEntries(pages), [pages]);
  usePreloadPageImages(pageImageEntries, currentPageNumber, {
    concurrency: 3,
    radius: 3,
    linkId,
  });

  const currentPage = useMemo(() => {
    if (!pagesMap.size) return null;
    return pagesMap.get(currentPageNumber) || null;
  }, [pagesMap, currentPageNumber]);

  const [visiblePages, setVisiblePages] = useState<number[]>([]);

  useEffect(() => {
    if (!scrollContainer || !ready) return;
    const ratios = new Map<number, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const pageNumber = Number(
            (entry.target as HTMLElement).dataset["pageNumber"],
          );
          if (!Number.isFinite(pageNumber)) continue;
          ratios.set(pageNumber, entry.intersectionRatio);
        }
        const nextVisible = [...ratios.entries()]
          .filter(([, ratio]) => ratio >= 0.5)
          .map(([page]) => page)
          .sort((a, b) => a - b);
        setVisiblePages((prev) =>
          prev.length === nextVisible.length &&
          prev.every((page, i) => page === nextVisible[i])
            ? prev
            : nextVisible,
        );
      },
      { root: scrollContainer, threshold: [0, 0.25, 0.5, 0.75, 1] },
    );

    const observed = new Set<Element>();
    const attach = () => {
      const nodes =
        scrollContainer.querySelectorAll<HTMLElement>("[data-page-number]");
      for (const node of observed) {
        if (!node.isConnected) {
          observer.unobserve(node);
          observed.delete(node);
          ratios.delete(Number((node as HTMLElement).dataset["pageNumber"]));
        }
      }
      nodes.forEach((node) => {
        if (observed.has(node)) return;
        observed.add(node);
        observer.observe(node);
      });
    };

    attach();
    const mutations = new MutationObserver(attach);
    mutations.observe(scrollContainer, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      mutations.disconnect();
      setVisiblePages([]);
    };
  }, [scrollContainer, ready, pages.length]);

  const { updateActivity, isInactive, inactiveSince } =
    useVisiblePageViewTracking(
      {
        linkId,
        documentId,
        viewId,
        dataRoomId,
        versionNumber,
        isPreview,
        enabled: ready,
      },
      visiblePages,
      pdfPageCount,
    );

  // No per-container activity listeners: useViewerIdle owns that signal and a
  // second path would duplicate the state machine.

  useEffect(() => {
    if (!scrollContainer) return;

    // Cached page elements (refreshed when stale/disconnected): avoids a
    // querySelectorAll + layout reads per scroll event.
    let cachedPages: HTMLElement[] = [];
    const refreshPages = () => {
      cachedPages = [
        ...scrollContainer.querySelectorAll<HTMLElement>("[data-page-number]"),
      ];
    };
    refreshPages();

    const getPageNumberAtAnchor = (anchorY: number): number | null => {
      const containerRect = scrollContainer.getBoundingClientRect();
      if (
        cachedPages.length === 0 ||
        cachedPages.some((el) => !el.isConnected)
      ) {
        refreshPages();
      }
      const pageElements = cachedPages;
      if (pageElements.length === 0) return null;

      let bestPageNumber: number | null = null;
      let bestDistance = Infinity;

      pageElements.forEach((el) => {
        const pageNumber = Number(el.dataset["pageNumber"]);
        if (!Number.isFinite(pageNumber)) return;

        const rect = el.getBoundingClientRect();
        const top = rect.top - containerRect.top + scrollContainer.scrollTop;
        const bottom = top + el.offsetHeight;

        if (anchorY >= top && anchorY <= bottom) {
          bestPageNumber = pageNumber;
          bestDistance = 0;
          return;
        }

        const center = (top + bottom) / 2;
        const distance = Math.abs(center - anchorY);
        if (distance < bestDistance) {
          bestDistance = distance;
          bestPageNumber = pageNumber;
        }
      });

      return bestPageNumber;
    };

    let scrollRaf: number | null = null;
    const runScrollCheck = () => {
      scrollRaf = null;
      if (isFullscreenTransitionRef.current) return;

      const anchorY =
        scrollContainer.scrollTop + scrollContainer.clientHeight / 2;
      const pageNumberAtAnchor = getPageNumberAtAnchor(anchorY);
      if (
        pageNumberAtAnchor === null ||
        pageNumberAtAnchor === pageNumberRef.current
      ) {
        return;
      }

      // Navigation follows the centered page; dwell follows page visibility.
      setCurrentPageNumber(pageNumberAtAnchor);
    };
    const handleScroll = () => {
      if (scrollRaf !== null) return;
      scrollRaf = requestAnimationFrame(runScrollCheck);
    };

    scrollContainer.addEventListener("scroll", handleScroll, { passive: true });
    runScrollCheck();
    return () => {
      scrollContainer.removeEventListener("scroll", handleScroll);
      if (scrollRaf !== null) cancelAnimationFrame(scrollRaf);
    };
  }, [scrollContainer]);

  return {
    currentPageNumber,
    pageNumberRef,
    isFullscreenTransitionRef,
    currentPage,
    updateActivity,
    isInactive,
    inactiveSince,
  };
}

export type ZoomPage = ReturnType<typeof useZoomPage>;
