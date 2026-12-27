"use client";

import { useCallback, useState } from "react";

import { clamp as clampNumber } from "@hvelv/shared/lib/math";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import { usePageViewTracking } from "@/lib/tracking/usePageViewTracking";

interface SinglePageOptions {
  linkId: string;
  documentId: string;
  viewId?: string | undefined;
  dataRoomId?: string | undefined;
  versionNumber?: number | undefined;
  isPreview?: boolean | undefined;
  pdfPageCount: number;
  maxPages: number;
  hasCustomFieldsPage: boolean;
  containerRef: React.RefObject<HTMLDivElement | null>;
  ready: boolean;
}

export function useSinglePage({
  linkId,
  documentId,
  viewId,
  dataRoomId,
  versionNumber,
  isPreview = false,
  pdfPageCount,
  maxPages,
  hasCustomFieldsPage,
  containerRef,
  ready,
}: SinglePageOptions) {
  const [currentPage, setCurrentPage] = useState(1);

  const isCustomFieldsPage =
    hasCustomFieldsPage && currentPage === pdfPageCount + 1;

  const {
    trackPageViewSafely,
    resetTrackingState,
    startIntervalTracking,
    stopIntervalTracking,
    getActiveDuration,
    takeDuration,
    updateActivity,
    isInactive,
    inactiveSince,
  } = usePageViewTracking(
    {
      linkId,
      documentId,
      viewId,
      dataRoomId,
      versionNumber,
      isPreview,
      enabled: ready,
    },
    currentPage,
    pdfPageCount,
  );

  const navigateToPage = useCallback(
    (nextPage: number) => {
      const safePage = clampNumber(nextPage, 1, maxPages);
      if (safePage === currentPage) return;

      setCurrentPage(safePage);

      const el = containerRef.current;
      if (el) {
        el.scrollTop = 0;
        el.scrollLeft = 0;
      }
    },
    [currentPage, maxPages, containerRef],
  );

  const handlePreviousPage = useCallback(() => {
    if (currentPage <= 1) return;
    navigateToPage(currentPage - 1);
  }, [currentPage, navigateToPage]);

  const handleNextPage = useCallback(() => {
    if (currentPage >= maxPages) return;
    navigateToPage(currentPage + 1);
  }, [currentPage, maxPages, navigateToPage]);

  useKeyboardShortcut(["arrowleft", "arrowup"], () => handlePreviousPage(), {
    enabled: true,
  });
  useKeyboardShortcut(["arrowright", "arrowdown"], () => handleNextPage(), {
    enabled: true,
  });

  return {
    currentPage,
    setCurrentPage,
    isCustomFieldsPage,
    trackPageViewSafely,
    resetTrackingState,
    startIntervalTracking,
    stopIntervalTracking,
    getActiveDuration,
    takeDuration,
    updateActivity,
    isInactive,
    inactiveSince,
    navigateToPage,
    handlePreviousPage,
    handleNextPage,
  };
}
