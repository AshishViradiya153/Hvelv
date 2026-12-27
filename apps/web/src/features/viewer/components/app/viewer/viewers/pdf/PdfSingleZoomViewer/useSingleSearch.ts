"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import { useSearchCallbacks } from "@/features/viewer/hooks/load/useSearchCallbacks";
import type { PdfSearchMatch } from "@/features/viewer/hooks/pdf/usePdfSearch";
import {
  projectPageRecordMetadata,
  usePdfViewerSearch,
} from "@/features/viewer/hooks/pdf/usePdfViewerSearch";

import type { PdfPage } from "./types";

interface SingleSearchOptions {
  enableSearch: boolean;
  documentId: string;
  linkId?: string | undefined;
  viewId?: string | undefined;
  assetToken?: string | null | undefined;
  previewToken?: string | null | undefined;
  versionNumber?: number | undefined;
  currentPage: number;
  currentPageRecord: PdfPage | null;
  currentPageImage: string | null;
  viewportSize: { width: number; height: number };
  zoom: number;
  pageSidePaddingPx: number;
  navigateToPage: (pageNumber: number) => void;
  scrollContainer: HTMLDivElement | null;
}

export function useSingleSearch({
  enableSearch,
  documentId,
  linkId,
  viewId,
  assetToken,
  previewToken,
  versionNumber,
  currentPage,
  currentPageRecord,
  currentPageImage,
  viewportSize,
  zoom,
  pageSidePaddingPx,
  navigateToPage,
  scrollContainer,
}: SingleSearchOptions) {
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const projectedRecord = useMemo(
    () => projectPageRecordMetadata(currentPageRecord),
    [currentPageRecord],
  );

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    scrollContainerRef.current = scrollContainer;
  }, [scrollContainer]);

  // Tracks page-image load for search scroll; UI load/error lives in PdfPageImage.
  const [imageLoaded, setImageLoaded] = useState(false);

  const scrollToPosition = useCallback(
    (x: number, y: number) => {
      const container = scrollContainer;
      if (!container) return;

      const maxScrollX = Math.max(
        0,
        container.scrollWidth - container.clientWidth,
      );
      const maxScrollY = Math.max(
        0,
        container.scrollHeight - container.clientHeight,
      );

      container.scrollTo({
        left: Math.max(0, Math.min(x, maxScrollX)),
        top: Math.max(0, Math.min(y, maxScrollY)),
        behavior: "smooth",
      });
    },
    [scrollContainer],
  );

  const {
    searchQuery,
    setSearchQuery,
    searchMatches,
    currentMatchIndex,
    setCurrentMatchIndex,
    isCommandSearchOpen,
    setIsCommandSearchOpen,
    pendingCommandClose,
    setPendingCommandClose,
    isSearching,
    highlightMatches,
    performSearch,
    handleNextMatch,
    handlePreviousMatch,
    scrollToMatch,
  } = usePdfViewerSearch({
    enableSearch,
    documentId,
    linkId,
    viewId,
    assetToken,
    previewToken,
    versionNumber,
    currentPage,
    currentPageRecord: projectedRecord,
    viewportWidth: viewportSize.width,
    viewportHeight: viewportSize.height,
    zoom,
    pageSidePaddingPx,
    onNavigateToPage: (pageNumber) => {
      navigateToPage(pageNumber);
    },
    onScrollToPosition: scrollToPosition,
    scrollContainerRef,
  });

  const {
    handleSearchClose,
    handleSearchQueryChange,
    handleCommandSearchClose,
    createNavigateToMatch,
  } = useSearchCallbacks({
    setSearchQuery,
    performSearch,
    setCurrentMatchIndex,
    setIsCommandSearchOpen,
    setPendingCommandClose,
    searchMatches,
  });

  const [prevCurrentPageImage, setPrevCurrentPageImage] =
    useState(currentPageImage);
  if (prevCurrentPageImage !== currentPageImage) {
    setPrevCurrentPageImage(currentPageImage);
    setImageLoaded(false);
  }

  const scrollTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  useEffect(() => {
    if (scrollTimeoutRef.current) {
      clearTimeout(scrollTimeoutRef.current);
      scrollTimeoutRef.current = null;
    }

    if (
      !enableSearch ||
      searchMatches.length === 0 ||
      !scrollContainer ||
      currentMatchIndex < 0 ||
      currentMatchIndex >= searchMatches.length
    ) {
      return;
    }

    const activeMatch = searchMatches[currentMatchIndex];
    if (!activeMatch || activeMatch.pageNumber !== currentPage) return;

    if (!imageLoaded || !currentPageRecord?.metadata) {
      return;
    }

    scrollTimeoutRef.current = setTimeout(() => {
      if (
        activeMatch.pageNumber === currentPage &&
        currentPageRecord.metadata
      ) {
        scrollToMatch(activeMatch);

        if (
          pendingCommandClose &&
          isCommandSearchOpen &&
          pendingCommandClose.pageNumber === currentPage &&
          pendingCommandClose.matchIndex === currentMatchIndex
        ) {
          setIsCommandSearchOpen(false);
          setPendingCommandClose(null);
        }
      }
      scrollTimeoutRef.current = null;
    }, 150);

    return () => {
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
        scrollTimeoutRef.current = null;
      }
    };
  }, [
    enableSearch,
    searchMatches,
    currentMatchIndex,
    currentPage,
    currentPageRecord,
    currentPageImage,
    imageLoaded,
    scrollContainer,
    scrollToMatch,
    pendingCommandClose,
    isCommandSearchOpen,
    setIsCommandSearchOpen,
    setPendingCommandClose,
  ]);

  useKeyboardShortcut(
    ["meta+k", "ctrl+k"],
    () => {
      if (enableSearch) {
        setIsCommandSearchOpen(true);
      }
    },
    { enabled: enableSearch },
  );

  const onNavigateToMatch = useCallback(
    (match: PdfSearchMatch) => {
      if (match.pageNumber !== currentPage) {
        navigateToPage(match.pageNumber);
      } else {
        scrollToMatch(match);
      }
    },
    [currentPage, navigateToPage, scrollToMatch],
  );

  const onNavigateToMatchHandler = useMemo(
    () =>
      createNavigateToMatch
        ? createNavigateToMatch(onNavigateToMatch)
        : undefined,
    [createNavigateToMatch, onNavigateToMatch],
  );

  return {
    isSearchExpanded,
    setIsSearchExpanded,
    imageLoaded,
    setImageLoaded,
    searchQuery,
    setSearchQuery,
    searchMatches,
    currentMatchIndex,
    setCurrentMatchIndex,
    isCommandSearchOpen,
    setIsCommandSearchOpen,
    pendingCommandClose,
    setPendingCommandClose,
    isSearching,
    highlightMatches,
    performSearch,
    handleNextMatch,
    handlePreviousMatch,
    scrollToMatch,
    handleSearchClose,
    handleSearchQueryChange,
    handleCommandSearchClose,
    onNavigateToMatchHandler,
  };
}
