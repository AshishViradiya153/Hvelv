"use client";

import * as React from "react";

import { contentWidth, displaySize } from "@hvelv/ui/lib/viewerSize";

import { MAX_QUERY_LENGTH, MIN_QUERY_LENGTH } from "@/lib/pdf/searchTypes";
import {
  getPdfPageDimensions,
  pdfToImageCoords,
} from "@/lib/utils/pdfCoordinates";

import type { HighlightMatch } from "../../components/app/viewer/viewers/pdf/PdfHighlightOverlay";
import { usePdfSearch, type PdfSearchMatch } from "./usePdfSearch";

/** Shared page-record projection for the zoom/single search wrappers:
 * callers memoize on the record so callbacks stay stable across renders. */
export function projectPageRecordMetadata(
  record: {
    metadata?:
      | {
          width?: number | undefined;
          height?: number | undefined;
          scaleFactor?: number | undefined;
          originalWidth?: number | undefined;
          originalHeight?: number | undefined;
        }
      | undefined;
  } | null,
): PdfViewerSearchOptions["currentPageRecord"] {
  if (!record) return null;
  const m = record.metadata;
  return {
    metadata: m
      ? {
          width: m.width,
          height: m.height,
          scaleFactor: m.scaleFactor,
          originalWidth: m.originalWidth,
          originalHeight: m.originalHeight,
        }
      : undefined,
  };
}

interface PdfViewerSearchOptions {
  enableSearch: boolean;
  documentId: string;
  linkId?: string | undefined;
  viewId?: string | undefined;
  assetToken?: string | null | undefined;
  previewToken?: string | null | undefined;
  versionNumber?: number | null | undefined;
  currentPage: number;
  currentPageRecord: {
    metadata?:
      | {
          width?: number | undefined;
          height?: number | undefined;
          scaleFactor?: number | undefined;
          originalWidth?: number | undefined;
          originalHeight?: number | undefined;
        }
      | undefined;
  } | null;
  viewportWidth: number;
  viewportHeight: number;
  zoom: number;
  pageSidePaddingPx?: number | undefined;
  onNavigateToPage: (pageNumber: number, behavior?: "auto" | "smooth") => void;
  onScrollToPosition?: ((x: number, y: number) => void) | undefined;
  scrollContainerRef?: React.RefObject<HTMLElement | null> | undefined;
  pagesMap?:
    | Map<
        number,
        {
          metadata?:
            | { width?: number | undefined; height?: number | undefined }
            | undefined;
        }
      >
    | undefined;
  pageBaseWidthScale?: number | undefined;
}

interface PdfViewerSearchReturn {
  searchQuery: string;
  setSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  searchMatches: PdfSearchMatch[];
  currentMatchIndex: number;
  setCurrentMatchIndex: React.Dispatch<React.SetStateAction<number>>;
  isCommandSearchOpen: boolean;
  setIsCommandSearchOpen: React.Dispatch<React.SetStateAction<boolean>>;
  pendingCommandClose: { pageNumber: number; matchIndex: number } | null;
  setPendingCommandClose: React.Dispatch<
    React.SetStateAction<{ pageNumber: number; matchIndex: number } | null>
  >;
  isSearching: boolean;
  highlightMatches: HighlightMatch[];
  performSearch: (query: string) => void;
  handleNextMatch: () => void;
  handlePreviousMatch: () => void;
  scrollToMatch: (match: PdfSearchMatch) => void;
}

const VISIBILITY_MARGIN_PX = 50;
const VISIBILITY_CACHE_SIZE = 50;
const VISIBILITY_CACHE_TTL_MS = 100;

function usesMeasuredScroll(
  scrollContainerRef: React.RefObject<HTMLElement | null> | undefined,
): boolean {
  return Boolean(scrollContainerRef?.current);
}

function isValidMatch(match: unknown): match is PdfSearchMatch {
  if (!match || typeof match !== "object") return false;
  const typedMatch = match as Partial<PdfSearchMatch>;
  return (
    typeof typedMatch.pageNumber === "number" &&
    typedMatch.pageNumber >= 1 &&
    typedMatch.bbox !== undefined &&
    typeof typedMatch.bbox.x === "number" &&
    typeof typedMatch.bbox.y === "number" &&
    typeof typedMatch.bbox.width === "number" &&
    typeof typedMatch.bbox.height === "number" &&
    typedMatch.bbox.width >= 0 &&
    typedMatch.bbox.height >= 0
  );
}

function isValidQuery(query: unknown): query is string {
  return (
    typeof query === "string" &&
    query.trim().length >= MIN_QUERY_LENGTH &&
    query.trim().length <= MAX_QUERY_LENGTH
  );
}

function pageRectInContainer(
  scrollContainer: HTMLElement,
  pageNumber: number,
): { left: number; top: number; width: number; height: number } | null {
  const pageEl = scrollContainer.querySelector<HTMLElement>(
    `[data-page-number="${pageNumber}"]`,
  );
  const imageEl = pageEl?.querySelector<HTMLImageElement>("img");
  if (!imageEl) return null;

  const containerRect = scrollContainer.getBoundingClientRect();
  const imageRect = imageEl.getBoundingClientRect();
  return {
    left: imageRect.left - containerRect.left + scrollContainer.scrollLeft,
    top: imageRect.top - containerRect.top + scrollContainer.scrollTop,
    width: imageRect.width,
    height: imageRect.height,
  };
}

class VisibilityCache {
  private cache = new Map<string, { result: boolean; timestamp: number }>();
  private readonly maxSize: number;
  private readonly ttl: number;

  constructor(maxSize = VISIBILITY_CACHE_SIZE, ttl = VISIBILITY_CACHE_TTL_MS) {
    this.maxSize = maxSize;
    this.ttl = ttl;
  }

  get(key: string): boolean | null {
    const entry = this.cache.get(key);
    if (!entry) return null;

    const age = Date.now() - entry.timestamp;
    if (age > this.ttl) {
      this.cache.delete(key);
      return null;
    }

    return entry.result;
  }

  set(key: string, result: boolean): void {
    if (this.cache.size >= this.maxSize && !this.cache.has(key)) {
      const firstKey = this.cache.keys().next().value;
      if (firstKey) this.cache.delete(firstKey);
    }

    this.cache.set(key, { result, timestamp: Date.now() });
  }

  clear(): void {
    this.cache.clear();
  }
}

export function usePdfViewerSearch({
  enableSearch,
  documentId,
  linkId,
  viewId,
  assetToken,
  previewToken,
  versionNumber,
  currentPage,
  currentPageRecord,
  viewportWidth,
  viewportHeight,
  zoom,
  pageSidePaddingPx = 16,
  onNavigateToPage,
  onScrollToPosition,
  scrollContainerRef,
  pagesMap,
  pageBaseWidthScale = 1,
}: PdfViewerSearchOptions): PdfViewerSearchReturn {
  const [searchQuery, setSearchQuery] = React.useState("");
  const [searchMatches, setSearchMatches] = React.useState<PdfSearchMatch[]>(
    [],
  );
  const [currentMatchIndex, setCurrentMatchIndex] = React.useState(0);
  const [isCommandSearchOpen, setIsCommandSearchOpen] = React.useState(false);
  const [pendingCommandClose, setPendingCommandClose] = React.useState<{
    pageNumber: number;
    matchIndex: number;
  } | null>(null);

  const lastSearchQueryRef = React.useRef<string>("");
  const [visibilityCache] = React.useState(() => new VisibilityCache());

  React.useEffect(() => {
    return () => {
      visibilityCache.clear();
    };
  }, [searchQuery, visibilityCache]);

  const isEnabled = React.useMemo(() => {
    if (!enableSearch || !documentId) return false;
    return Boolean(linkId && viewId && (assetToken || previewToken));
  }, [enableSearch, documentId, linkId, viewId, assetToken, previewToken]);

  const {
    search: performPdfSearch,
    isReady: isPdfReady,
    isSearching: isPdfSearching,
    cancelSearch,
  } = usePdfSearch({
    documentId: documentId || "",
    linkId: enableSearch ? linkId : undefined,
    viewId: enableSearch ? viewId : undefined,
    assetToken: enableSearch ? assetToken : undefined,
    previewToken: enableSearch ? previewToken : undefined,
    versionNumber,
    enabled: isEnabled,
  });

  const latestSearchTokenRef = React.useRef(0);
  const navTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const navRafRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (navTimerRef.current) clearTimeout(navTimerRef.current);
      if (navRafRef.current !== null) cancelAnimationFrame(navRafRef.current);
    };
  }, []);
  const isSearching = Boolean(searchQuery.trim()) && isPdfSearching;

  const performSearch = React.useCallback(
    (query: string) => {
      if (!isEnabled || !isPdfReady || !documentId || !isValidQuery(query)) {
        latestSearchTokenRef.current += 1;
        cancelSearch();
        setSearchMatches([]);
        setCurrentMatchIndex(0);
        lastSearchQueryRef.current = "";
        return;
      }

      const trimmedQuery = query.trim();

      if (trimmedQuery === lastSearchQueryRef.current) {
        return;
      }

      latestSearchTokenRef.current += 1;
      const token = latestSearchTokenRef.current;
      lastSearchQueryRef.current = trimmedQuery;
      if (navTimerRef.current) clearTimeout(navTimerRef.current);
      if (navRafRef.current !== null) cancelAnimationFrame(navRafRef.current);
      visibilityCache.clear();
      setCurrentMatchIndex(0);
      setSearchMatches([]);

      void performPdfSearch(trimmedQuery)
        .then((matches) => {
          if (latestSearchTokenRef.current !== token) return;
          setSearchMatches(matches);
        })
        .catch(() => {
          if (latestSearchTokenRef.current !== token) return;
          lastSearchQueryRef.current = "";
          setSearchMatches([]);
        });
    },
    [
      isEnabled,
      isPdfReady,
      performPdfSearch,
      cancelSearch,
      documentId,
      visibilityCache,
    ],
  );

  const calculateDisplayDimensions = React.useCallback(
    (
      pageMetadata:
        | { width?: number | undefined; height?: number | undefined }
        | null
        | undefined,
    ): { displayWidthPx: number; displayHeightPx: number } => {
      const maxWidth = contentWidth(viewportWidth, pageSidePaddingPx);
      const metaWidth = pageMetadata?.width || 0;
      const metaHeight = pageMetadata?.height || 0;
      const natural =
        metaWidth > 0 && metaHeight > 0
          ? {
              width: metaWidth * pageBaseWidthScale,
              height: metaHeight * pageBaseWidthScale,
            }
          : null;
      const { width, height } = displaySize({
        natural,
        contentWidth: maxWidth,
        zoom,
      });

      return { displayWidthPx: width, displayHeightPx: height };
    },
    [viewportWidth, pageSidePaddingPx, zoom, pageBaseWidthScale],
  );

  const scrollToMatch = React.useCallback(
    (match: PdfSearchMatch) => {
      if (!isValidMatch(match)) return;

      const pageRecord = pagesMap?.get(match.pageNumber) || null;
      const matchPageMetadata =
        pageRecord?.metadata || currentPageRecord?.metadata;
      if (!matchPageMetadata) return;

      const pdfDimensions = getPdfPageDimensions(matchPageMetadata);
      const { displayWidthPx, displayHeightPx } =
        calculateDisplayDimensions(matchPageMetadata);

      const imageBbox = pdfToImageCoords({
        pdfBbox: match.bbox,
        pdfPageWidth: pdfDimensions.width,
        pdfPageHeight: pdfDimensions.height,
        imageWidth: displayWidthPx,
        imageHeight: displayHeightPx,
      });

      if (navRafRef.current !== null) cancelAnimationFrame(navRafRef.current);
      navRafRef.current = requestAnimationFrame(() => {
        navRafRef.current = null;
        if (!onScrollToPosition) return;

        const scrollContainer = scrollContainerRef?.current;
        if (usesMeasuredScroll(scrollContainerRef) && scrollContainer) {
          const pageRect = pageRectInContainer(
            scrollContainer,
            match.pageNumber,
          );
          if (!pageRect) return;

          const renderedBbox = pdfToImageCoords({
            pdfBbox: match.bbox,
            pdfPageWidth: pdfDimensions.width,
            pdfPageHeight: pdfDimensions.height,
            imageWidth: pageRect.width,
            imageHeight: pageRect.height,
          });
          const matchCenterX =
            pageRect.left + renderedBbox.x + renderedBbox.width / 2;
          const matchCenterY =
            pageRect.top + renderedBbox.y + renderedBbox.height / 2;
          onScrollToPosition(
            Math.max(0, matchCenterX - viewportWidth / 2),
            Math.max(0, matchCenterY - viewportHeight / 2),
          );
          return;
        }

        const matchCenterX = imageBbox.x + imageBbox.width / 2;
        const matchCenterY = imageBbox.y + imageBbox.height / 2;
        const scrollX = Math.max(0, matchCenterX - viewportWidth / 2);
        const scrollY = Math.max(0, matchCenterY - viewportHeight / 2);
        onScrollToPosition(scrollX, scrollY);
      });
    },
    [
      currentPageRecord,
      pagesMap,
      calculateDisplayDimensions,
      scrollContainerRef,
      onScrollToPosition,
      viewportWidth,
      viewportHeight,
    ],
  );

  const isMatchVisible = React.useCallback(
    (match: PdfSearchMatch): boolean => {
      if (
        !isValidMatch(match) ||
        match.pageNumber !== currentPage ||
        !currentPageRecord?.metadata
      ) {
        return false;
      }

      const scrollContainer = scrollContainerRef?.current;
      if (!usesMeasuredScroll(scrollContainerRef) || !scrollContainer) {
        return true;
      }

      const cacheKey = `${match.pageNumber}-${match.bbox.x}-${match.bbox.y}-${currentPage}-${scrollContainer.scrollLeft}-${scrollContainer.scrollTop}`;
      const cached = visibilityCache.get(cacheKey);
      if (cached !== null) return cached;

      const pageRect = pageRectInContainer(scrollContainer, match.pageNumber);
      if (!pageRect) {
        visibilityCache.set(cacheKey, false);
        return false;
      }

      const pdfDimensions = getPdfPageDimensions(currentPageRecord.metadata);
      const imageBbox = pdfToImageCoords({
        pdfBbox: match.bbox,
        pdfPageWidth: pdfDimensions.width,
        pdfPageHeight: pdfDimensions.height,
        imageWidth: pageRect.width,
        imageHeight: pageRect.height,
      });

      const matchTop = pageRect.top + imageBbox.y;
      const matchBottom = matchTop + imageBbox.height;
      const matchLeft = pageRect.left + imageBbox.x;
      const matchRight = matchLeft + imageBbox.width;
      const viewportTop = scrollContainer.scrollTop;
      const viewportBottom = viewportTop + scrollContainer.clientHeight;
      const viewportLeft = scrollContainer.scrollLeft;
      const viewportRight = viewportLeft + scrollContainer.clientWidth;

      const isVisible =
        matchBottom + VISIBILITY_MARGIN_PX >= viewportTop &&
        matchTop - VISIBILITY_MARGIN_PX <= viewportBottom &&
        matchRight + VISIBILITY_MARGIN_PX >= viewportLeft &&
        matchLeft - VISIBILITY_MARGIN_PX <= viewportRight;

      visibilityCache.set(cacheKey, isVisible);
      return isVisible;
    },
    [currentPage, currentPageRecord, scrollContainerRef, visibilityCache],
  );

  const navigateToMatch = React.useCallback(
    (match: PdfSearchMatch, index: number) => {
      if (!isValidMatch(match)) return;

      setCurrentMatchIndex(index);

      if (navTimerRef.current) clearTimeout(navTimerRef.current);
      if (match.pageNumber !== currentPage) {
        onNavigateToPage(match.pageNumber, "smooth");
        navTimerRef.current = setTimeout(() => {
          navTimerRef.current = null;
          scrollToMatch(match);
        }, 300);
      } else {
        if (!isMatchVisible(match)) {
          scrollToMatch(match);
        }
      }
    },
    [currentPage, onNavigateToPage, isMatchVisible, scrollToMatch],
  );

  const handleNextMatch = React.useCallback(() => {
    if (searchMatches.length === 0) return;

    const safeIndex = Math.max(
      0,
      Math.min(currentMatchIndex, searchMatches.length - 1),
    );
    const nextIndex = (safeIndex + 1) % searchMatches.length;
    const match = searchMatches[nextIndex];

    if (match) navigateToMatch(match, nextIndex);
  }, [searchMatches, currentMatchIndex, navigateToMatch]);

  const handlePreviousMatch = React.useCallback(() => {
    if (searchMatches.length === 0) return;

    const safeIndex = Math.max(
      0,
      Math.min(currentMatchIndex, searchMatches.length - 1),
    );
    const prevIndex =
      safeIndex === 0 ? searchMatches.length - 1 : safeIndex - 1;
    const match = searchMatches[prevIndex];

    if (match) navigateToMatch(match, prevIndex);
  }, [searchMatches, currentMatchIndex, navigateToMatch]);

  const highlightMatches = React.useMemo<HighlightMatch[]>(() => {
    return searchMatches.map((match, index) => ({
      pageNumber: match.pageNumber,
      bbox: match.bbox,
      isActive: index === currentMatchIndex,
    }));
  }, [searchMatches, currentMatchIndex]);

  return React.useMemo(
    () => ({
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
    }),
    [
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
    ],
  );
}
