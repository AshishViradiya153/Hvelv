"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type RefObject,
} from "react";

import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import type { PdfViewerPage } from "@/features/viewer/components/app/viewer/viewers/pdf/PdfOuterZoomViewer/types";
import { useSearchCallbacks } from "@/features/viewer/hooks/load/useSearchCallbacks";
import type { PdfSearchMatch } from "@/features/viewer/hooks/pdf/usePdfSearch";
import {
  projectPageRecordMetadata,
  usePdfViewerSearch,
} from "@/features/viewer/hooks/pdf/usePdfViewerSearch";

interface ZoomSearchOptions {
  enableSearch: boolean;
  documentId: string;
  linkId: string;
  viewId?: string | undefined;
  assetToken?: string | null | undefined;
  previewToken?: string | null | undefined;
  versionNumber?: number | undefined;
  currentPageNumber: number;
  currentPageRecord: PdfViewerPage | null;
  viewportWidth: number;
  viewportHeight: number;
  zoom: number;
  pageSidePaddingPx: number;
  scrollToPageNumber: (
    pageNumber: number,
    behavior?: "auto" | "smooth",
  ) => void;
  scrollToPosition: (x: number, y: number) => void;
  scrollContainerRef: RefObject<HTMLDivElement | null>;
  pagesMap: Map<number, PdfViewerPage>;
  pageBaseWidthScale?: number | undefined;
}

export function useZoomSearch({
  enableSearch,
  documentId,
  linkId,
  viewId,
  assetToken,
  previewToken,
  versionNumber,
  currentPageNumber,
  currentPageRecord,
  viewportWidth,
  viewportHeight,
  zoom,
  pageSidePaddingPx,
  scrollToPageNumber,
  scrollToPosition,
  scrollContainerRef,
  pagesMap,
  pageBaseWidthScale,
}: ZoomSearchOptions) {
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const projectedRecord = useMemo(
    () => projectPageRecordMetadata(currentPageRecord),
    [currentPageRecord],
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
    enableSearch: Boolean(
      enableSearch &&
      documentId &&
      linkId &&
      viewId &&
      (assetToken || previewToken),
    ),
    documentId: documentId || "",
    linkId: enableSearch ? linkId : undefined,
    viewId: enableSearch ? viewId : undefined,
    assetToken: enableSearch ? assetToken : undefined,
    previewToken: enableSearch ? previewToken : undefined,
    versionNumber,
    currentPage: currentPageNumber,
    currentPageRecord: projectedRecord,
    viewportWidth,
    viewportHeight,
    zoom,
    pageSidePaddingPx,
    onNavigateToPage: (pageNumber, behavior) => {
      scrollToPageNumber(pageNumber, behavior || "smooth");
    },
    onScrollToPosition: scrollToPosition,
    scrollContainerRef,
    pagesMap,
    pageBaseWidthScale,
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

  const onNavigateToMatch = useCallback(
    (match: PdfSearchMatch) => {
      if (match.pageNumber !== currentPageNumber) {
        scrollToPageNumber(match.pageNumber, "smooth");
      } else {
        scrollToMatch(match);
      }
    },
    [currentPageNumber, scrollToPageNumber, scrollToMatch],
  );

  const onNavigateToMatchHandler = useMemo(
    () =>
      createNavigateToMatch
        ? createNavigateToMatch(onNavigateToMatch)
        : undefined,
    [createNavigateToMatch, onNavigateToMatch],
  );

  useEffect(() => {
    if (!enableSearch || !pendingCommandClose || !isCommandSearchOpen) {
      return;
    }

    const activeMatch = searchMatches[currentMatchIndex];
    if (
      activeMatch &&
      pendingCommandClose.pageNumber === activeMatch.pageNumber &&
      pendingCommandClose.matchIndex === currentMatchIndex &&
      activeMatch.pageNumber === currentPageNumber
    ) {
      setIsCommandSearchOpen(false);
      setPendingCommandClose(null);
    }
  }, [
    enableSearch,
    pendingCommandClose,
    isCommandSearchOpen,
    searchMatches,
    currentMatchIndex,
    currentPageNumber,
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

  return {
    isSearchExpanded,
    setIsSearchExpanded,
    searchQuery,
    setSearchQuery,
    searchMatches,
    currentMatchIndex,
    setCurrentMatchIndex,
    isCommandSearchOpen,
    setIsCommandSearchOpen,
    isSearching,
    highlightMatches,
    performSearch,
    handleNextMatch,
    handlePreviousMatch,
    handleSearchClose,
    handleSearchQueryChange,
    handleCommandSearchClose,
    onNavigateToMatchHandler,
  };
}

export type ZoomSearch = ReturnType<typeof useZoomSearch>;
