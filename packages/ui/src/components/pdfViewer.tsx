"use client";

import * as React from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { PDFDocumentProxy } from "pdfjs-dist";

import {
  Download,
  PanelLeft,
  RotateCw,
  Search,
  Upload,
} from "@hvelv/ui/components/icons";

import "react-pdf/dist/Page/TextLayer.css";

import { getPdfOptions, getPdfWorkerUrl } from "../lib/pdfjsAssets";
import { cn } from "../lib/utils";
import { Button } from "./button";
import {
  DocViewerThumbnailSidebar,
  useElementWidth,
  useInlineThumbnailSidebar,
} from "./documentViewerSidebar";
import { downloadRotatedPdf } from "./pdfViewerDownload";
import {
  areNumberSetsEqual,
  DEFAULT_PAGE_HEIGHT,
  DEFAULT_PAGE_RENDER_BUFFER,
  DEFAULT_PAGE_WIDTH,
  DEFAULT_ZOOM,
  getPageDimensions,
  getPageRenderPriority,
  getPdfDownloadFileName,
  getPdfPageMetrics,
  MAX_DEVICE_PIXEL_RATIO,
  normalizeRenderRange,
  normalizeRotation,
  PAGE_VIRTUALIZER_GAP,
  PAGE_VIRTUALIZER_PADDING,
  PDF_ZOOM_OPTIONS,
  SCROLL_IDLE_TIMEOUT_MS,
  SCROLL_VELOCITY_PX_PER_MS,
  THUMB_CHROME_HEIGHT,
  THUMBNAIL_ITEM_GAP,
  THUMBNAIL_PADDING,
  THUMBNAIL_WIDTH,
  type PageRotationDeltas,
  type PDFPageMetrics,
  type PDFViewerProps,
  type PDFViewerScrollDirection,
  type ReactPdfModule,
} from "./pdfViewerModel";
import { PDFViewerPage } from "./pdfViewerPage";
import {
  destroyPdf,
  PDFViewerLoadingSkeleton,
  SearchInput,
} from "./pdfViewerParts";
import { PDFSidebarThumbnail } from "./pdfViewerThumbnail";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import {
  ViewerToolbarIconButton,
  ViewerToolbarSeparator,
  ViewerToolbarZoomControls,
} from "./viewerToolbar";

export function PDFViewer({
  file,
  className,
  documentOptions,
  defaultThumbnailSidebarOpen = false,
  defaultZoom = DEFAULT_ZOOM,
  pageWidth = DEFAULT_PAGE_WIDTH,
  pageHeight = DEFAULT_PAGE_HEIGHT,
  pageNumbers,
  pageRenderBuffer = DEFAULT_PAGE_RENDER_BUFFER,
  setRenderRange,
  downloadFileName,
  showDownload = true,
  showRotateControls = true,
  showToolbar = true,
  showUpload = true,
  toolbarActions,
  pageClassName,
  renderPageOverlay,
  onActivePageChange,
  onDocumentLoadSuccess,
  onPdfUpload,
  onPagePointerDown,
  onPagePointerMove,
  onPagePointerUp,
  onPagePointerCancel,
  ref,
}: PDFViewerProps) {
  const [reactPdf, setReactPdf] = React.useState<ReactPdfModule | null>(null);
  const [pdfDocument, setPdfDocument] = React.useState<PDFDocumentProxy | null>(
    null,
  );
  const [pdfFile, setPdfFile] = React.useState(file ?? "");
  const [uploadedPdfFile, setUploadedPdfFile] = React.useState<File | null>(
    null,
  );
  const [numPages, setNumPages] = React.useState(0);
  const [activePage, setActivePage] = React.useState(1);
  const activePageRef = React.useRef(activePage);
  React.useEffect(() => {
    activePageRef.current = activePage;
  }, [activePage]);
  const [zoom, setZoom] = React.useState(defaultZoom);
  const [pageRotationDeltas, setPageRotationDeltas] =
    React.useState<PageRotationDeltas>(() => new Map());
  const [pageMetrics, setPageMetrics] = React.useState<
    Map<number, PDFPageMetrics>
  >(() => new Map());
  const [sidebarOpen, setSidebarOpen] = React.useState(
    defaultThumbnailSidebarOpen,
  );
  const [searchDraft, setSearchDraft] = React.useState("");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [isDocumentLoading, setIsDocumentLoading] = React.useState(true);
  const [isFirstPageRendering, setIsFirstPageRendering] = React.useState(true);
  const [settledPageNumbers, setSettledPageNumbers] = React.useState<
    Set<number>
  >(() => new Set());
  const [lowResolutionPageNumbers, setLowResolutionPageNumbers] =
    React.useState<Set<number>>(() => new Set());
  const [visiblePageNumbers, setVisiblePageNumbers] = React.useState<
    Set<number>
  >(() => new Set([1]));
  const [scrollState, setScrollState] = React.useState<{
    direction: PDFViewerScrollDirection;
    isFastScrolling: boolean;
  }>({ direction: "none", isFastScrolling: false });
  const [loadError, setLoadError] = React.useState(false);
  const [isPreparingDownload, setIsPreparingDownload] = React.useState(false);
  const viewportRef = React.useRef<HTMLDivElement>(null);
  const thumbnailViewportRef = React.useRef<HTMLDivElement>(null);
  const wasThumbnailVisibleRef = React.useRef(false);
  const [viewerShellRef, viewerShellWidth] = useElementWidth<HTMLDivElement>();
  const thumbnailClickScrollYRef = React.useRef<number | null>(null);
  const uploadInputRef = React.useRef<HTMLInputElement>(null);
  const pendingPageMetricsRef = React.useRef<Set<number>>(new Set());
  const pageMetricsGenerationRef = React.useRef(0);
  // Previous PDFDocumentProxy must be destroyed on replace/unmount:
  // pdf.js keeps the worker plus decoded pages alive otherwise.
  const pdfDocumentRef = React.useRef<PDFDocumentProxy | null>(null);
  React.useEffect(() => {
    return () => {
      const previous = pdfDocumentRef.current;
      pdfDocumentRef.current = null;
      if (previous) void destroyPdf(previous);
    };
  }, []);
  const scrollTrackerRef = React.useRef({
    scrollTop: 0,
    timestamp: 0,
  });

  const prevFileRef = React.useRef(file);
  React.useLayoutEffect(() => {
    if (prevFileRef.current === file) return;
    prevFileRef.current = file;
    setUploadedPdfFile(null);
    setPdfFile(file ?? "");
    setLoadError(false);
    setIsDocumentLoading(Boolean(file));
    setIsFirstPageRendering(Boolean(file));
    setSettledPageNumbers(new Set());
    const previous = pdfDocumentRef.current;
    pdfDocumentRef.current = null;
    if (previous) void destroyPdf(previous);
    setPdfDocument(null);
    pendingPageMetricsRef.current.clear();
    pageMetricsGenerationRef.current += 1;
    setNumPages(0);
    setActivePage(1);
    setPageMetrics(new Map());
    setPageRotationDeltas(new Map());
    setLowResolutionPageNumbers(new Set());
    setVisiblePageNumbers(new Set([1]));
    setScrollState({ direction: "none", isFastScrolling: false });
  }, [file]);

  React.useEffect(() => {
    let mounted = true;

    void import("react-pdf")
      .then((module) => {
        module.pdfjs.GlobalWorkerOptions.workerSrc = getPdfWorkerUrl();

        if (mounted) {
          setReactPdf(module);
        }
      })
      .catch(() => {
        if (mounted) {
          setLoadError(true);
          setIsDocumentLoading(false);
          setIsFirstPageRendering(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  React.useEffect(() => {
    if (!uploadedPdfFile) return;

    const objectUrl = URL.createObjectURL(uploadedPdfFile);
    setPdfFile(objectUrl);

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [uploadedPdfFile]);

  const renderedPageNumbers = React.useMemo(() => {
    if (pageNumbers?.length) return pageNumbers;

    return Array.from({ length: numPages || 1 }, (_, index) => index + 1);
  }, [numPages, pageNumbers]);

  const firstRenderedPage = renderedPageNumbers[0] ?? 1;
  const defaultPageMetrics = React.useMemo<PDFPageMetrics>(
    () => ({ width: pageWidth, height: pageHeight, rotation: 0 }),
    [pageHeight, pageWidth],
  );
  const getPageMetrics = React.useCallback(
    (pageNumber: number) => pageMetrics.get(pageNumber) ?? defaultPageMetrics,
    [defaultPageMetrics, pageMetrics],
  );
  const getEstimatedPageSize = React.useCallback(
    (index: number) => {
      const pageNumber = renderedPageNumbers[index] ?? firstRenderedPage;
      const metrics = getPageMetrics(pageNumber);
      const rotationDelta = pageRotationDeltas.get(pageNumber) ?? 0;
      const effectiveRotation = normalizeRotation(
        metrics.rotation + rotationDelta,
      );
      const dimensions = getPageDimensions(metrics, effectiveRotation);

      return dimensions.height * zoom + PAGE_VIRTUALIZER_GAP;
    },
    [
      firstRenderedPage,
      getPageMetrics,
      pageRotationDeltas,
      renderedPageNumbers,
      zoom,
    ],
  );
  const getEstimatedPageWidth = React.useCallback(
    (pageNumber: number) => {
      const metrics = getPageMetrics(pageNumber);
      const rotationDelta = pageRotationDeltas.get(pageNumber) ?? 0;
      const effectiveRotation = normalizeRotation(
        metrics.rotation + rotationDelta,
      );
      const dimensions = getPageDimensions(metrics, effectiveRotation);

      return dimensions.width * zoom;
    },
    [getPageMetrics, pageRotationDeltas, zoom],
  );
  const pageVirtualizer = useVirtualizer({
    count: renderedPageNumbers.length,
    estimateSize: getEstimatedPageSize,
    getItemKey: (index) => renderedPageNumbers[index] ?? index,
    getScrollElement: () => viewportRef.current,
    overscan: scrollState.isFastScrolling ? 14 : 8,
    paddingEnd: PAGE_VIRTUALIZER_PADDING,
    paddingStart: PAGE_VIRTUALIZER_PADDING,
    scrollPaddingStart: PAGE_VIRTUALIZER_PADDING,
  });
  const virtualPageItems = pageVirtualizer.getVirtualItems();
  const virtualPageNumbers = React.useMemo(
    () =>
      virtualPageItems.flatMap((virtualPage) => {
        const pageNumber = renderedPageNumbers[virtualPage.index];

        return pageNumber ? [pageNumber] : [];
      }),
    [renderedPageNumbers, virtualPageItems],
  );
  const virtualPageNumbersKey = virtualPageNumbers.join(",");
  const virtualPageNumberSet = React.useMemo(
    () =>
      new Set(
        virtualPageNumbersKey
          ? virtualPageNumbersKey
              .split(",")
              .map((pageNumber) => Number(pageNumber))
          : [],
      ),
    [virtualPageNumbersKey],
  );
  const maxEstimatedPageWidth = React.useMemo(() => {
    if (!renderedPageNumbers.length) return pageWidth * zoom;

    return renderedPageNumbers.reduce(
      (maxWidth, pageNumber) =>
        Math.max(maxWidth, getEstimatedPageWidth(pageNumber)),
      0,
    );
  }, [getEstimatedPageWidth, pageWidth, renderedPageNumbers, zoom]);
  const activePageIndex = React.useMemo(
    () => renderedPageNumbers.indexOf(activePage),
    [activePage, renderedPageNumbers],
  );
  const loadPageMetrics = React.useCallback(
    async (pageNumbersToLoad: number[]) => {
      const pdf = pdfDocument;

      if (!pdf) return;

      const generation = pageMetricsGenerationRef.current;
      const uniquePageNumbers = Array.from(new Set(pageNumbersToLoad)).filter(
        (pageNumber) =>
          pageNumber >= 1 &&
          pageNumber <= pdf.numPages &&
          !pageMetrics.has(pageNumber) &&
          !pendingPageMetricsRef.current.has(pageNumber),
      );

      if (!uniquePageNumbers.length) return;

      uniquePageNumbers.forEach((pageNumber) => {
        pendingPageMetricsRef.current.add(pageNumber);
      });

      const pageMetricEntries = await Promise.all(
        uniquePageNumbers.map(async (pageNumber) => {
          try {
            return [
              pageNumber,
              await getPdfPageMetrics(pdf, pageNumber),
            ] as const;
          } catch {
            return null;
          }
        }),
      );

      uniquePageNumbers.forEach((pageNumber) => {
        pendingPageMetricsRef.current.delete(pageNumber);
      });

      if (generation !== pageMetricsGenerationRef.current) return;

      const resolvedPageMetricEntries = pageMetricEntries.filter(
        (entry): entry is readonly [number, PDFPageMetrics] => Boolean(entry),
      );

      if (!resolvedPageMetricEntries.length) return;

      setPageMetrics((currentMetrics) => {
        const nextMetrics = new Map(currentMetrics);
        let changed = false;

        for (const [pageNumber, metrics] of resolvedPageMetricEntries) {
          if (nextMetrics.has(pageNumber)) continue;
          nextMetrics.set(pageNumber, metrics);
          changed = true;
        }

        return changed ? nextMetrics : currentMetrics;
      });
    },
    [pageMetrics, pdfDocument],
  );
  const resolvedDownloadFileName = React.useMemo(
    () => getPdfDownloadFileName(downloadFileName, pdfFile),
    [downloadFileName, pdfFile],
  );
  const defaultDocumentOptions = React.useMemo(
    () => (reactPdf ? getPdfOptions() : undefined),
    [reactPdf],
  );
  const resolvedDocumentOptions = documentOptions ?? defaultDocumentOptions;
  const hasPdfFile = Boolean(pdfFile);
  const controlsDisabled = !hasPdfFile || !reactPdf || !numPages;
  const downloadDisabled = controlsDisabled || isPreparingDownload;
  const isLoading =
    hasPdfFile && (!reactPdf || isDocumentLoading || isFirstPageRendering);
  const sidebarInline = useInlineThumbnailSidebar(viewerShellWidth);
  const thumbnailSidebarVisible = Boolean(
    sidebarOpen && !isLoading && !loadError,
  );
  const normalizedPageRenderBuffer = Math.max(0, Math.floor(pageRenderBuffer));
  const getThumbnailItemSize = React.useCallback(
    (index: number) => {
      const pageNumber = renderedPageNumbers[index] ?? firstRenderedPage;
      const metrics = getPageMetrics(pageNumber);
      const rotationDelta = pageRotationDeltas.get(pageNumber) ?? 0;
      const effectiveRotation = normalizeRotation(
        metrics.rotation + rotationDelta,
      );
      const dimensions = getPageDimensions(metrics, effectiveRotation);
      const thumbnailAspectRatio = dimensions.width / dimensions.height;

      return (
        THUMBNAIL_WIDTH / thumbnailAspectRatio +
        THUMB_CHROME_HEIGHT +
        THUMBNAIL_ITEM_GAP
      );
    },
    [
      firstRenderedPage,
      getPageMetrics,
      pageRotationDeltas,
      renderedPageNumbers,
    ],
  );
  const thumbnailVirtualizer = useVirtualizer({
    count: thumbnailSidebarVisible ? renderedPageNumbers.length : 0,
    estimateSize: getThumbnailItemSize,
    getItemKey: (index) => renderedPageNumbers[index] ?? index,
    getScrollElement: () => thumbnailViewportRef.current,
    overscan: 10,
    paddingEnd: THUMBNAIL_PADDING,
    paddingStart: THUMBNAIL_PADDING,
    scrollPaddingStart: THUMBNAIL_PADDING,
  });

  const renderRange = React.useMemo(() => {
    if (!renderedPageNumbers.length) {
      return { startPage: 1, endPage: 1 };
    }

    const slowTrailingBuffer =
      scrollState.direction === "none"
        ? 0
        : Math.min(2, normalizedPageRenderBuffer);
    const fastAheadBuffer = Math.max(normalizedPageRenderBuffer + 6, 8);
    const fastBehindBuffer = Math.min(1, normalizedPageRenderBuffer);
    const beforeBuffer = scrollState.isFastScrolling
      ? scrollState.direction === "backward"
        ? fastAheadBuffer
        : fastBehindBuffer
      : normalizedPageRenderBuffer +
        (scrollState.direction === "backward" ? slowTrailingBuffer : 0);
    const afterBuffer = scrollState.isFastScrolling
      ? scrollState.direction === "forward"
        ? fastAheadBuffer
        : fastBehindBuffer
      : normalizedPageRenderBuffer +
        (scrollState.direction === "forward" ? slowTrailingBuffer : 0);
    const defaultRange = normalizeRenderRange(
      {
        startPage: activePage - beforeBuffer,
        endPage: activePage + afterBuffer,
      },
      renderedPageNumbers,
    );
    const customRange = setRenderRange?.({
      ...defaultRange,
      activePage,
      isFastScrolling: scrollState.isFastScrolling,
      numPages,
      pageRenderBuffer: normalizedPageRenderBuffer,
      scrollDirection: scrollState.direction,
    });

    return normalizeRenderRange(
      customRange ?? defaultRange,
      renderedPageNumbers,
    );
  }, [
    activePage,
    normalizedPageRenderBuffer,
    numPages,
    renderedPageNumbers,
    scrollState.direction,
    scrollState.isFastScrolling,
    setRenderRange,
  ]);

  React.useEffect(() => {
    if (lowResolutionPageNumbers.size === 0) {
      return;
    }

    let hasStalePageNumber = false;

    for (const pageNumber of lowResolutionPageNumbers) {
      if (!virtualPageNumberSet.has(pageNumber)) {
        hasStalePageNumber = true;
      }
    }

    if (!hasStalePageNumber) {
      return;
    }

    setLowResolutionPageNumbers((currentPageNumbers) => {
      let changed = false;
      const nextPageNumbers = new Set(currentPageNumbers);

      for (const pageNumber of currentPageNumbers) {
        if (!virtualPageNumberSet.has(pageNumber)) {
          nextPageNumbers.delete(pageNumber);
          changed = true;
        }
      }

      return changed ? nextPageNumbers : currentPageNumbers;
    });
  }, [lowResolutionPageNumbers, virtualPageNumberSet]);

  const queuedPageNumbers = React.useMemo(() => {
    if (renderedPageNumbers.length <= 3) {
      return new Set(renderedPageNumbers);
    }

    const maxUnsettledPages = scrollState.isFastScrolling ? 4 : 8;
    const visibleUnsettledCandidates = virtualPageNumbers.filter(
      (pageNumber) =>
        visiblePageNumbers.has(pageNumber) &&
        !settledPageNumbers.has(pageNumber),
    );
    const unsettledCandidates = virtualPageNumbers
      .filter(
        (pageNumber) =>
          pageNumber >= renderRange.startPage &&
          pageNumber <= renderRange.endPage &&
          !visiblePageNumbers.has(pageNumber) &&
          !settledPageNumbers.has(pageNumber),
      )
      .sort(
        (leftPage, rightPage) =>
          getPageRenderPriority({
            activePage,
            pageNumber: leftPage,
            scrollDirection: scrollState.direction,
          }) -
          getPageRenderPriority({
            activePage,
            pageNumber: rightPage,
            scrollDirection: scrollState.direction,
          }),
      );

    return new Set(
      [...visibleUnsettledCandidates, ...unsettledCandidates].slice(
        0,
        maxUnsettledPages,
      ),
    );
  }, [
    activePage,
    renderRange.endPage,
    renderRange.startPage,
    renderedPageNumbers,
    scrollState.direction,
    scrollState.isFastScrolling,
    settledPageNumbers,
    visiblePageNumbers,
    virtualPageNumbers,
  ]);

  const pageNumbersForMetrics = React.useMemo(() => {
    const nextPageNumbers = new Set<number>([
      firstRenderedPage,
      activePage,
      ...visiblePageNumbers,
      ...virtualPageNumbers,
    ]);

    renderedPageNumbers.forEach((pageNumber) => {
      if (
        pageNumber >= renderRange.startPage &&
        pageNumber <= renderRange.endPage
      ) {
        nextPageNumbers.add(pageNumber);
      }
    });

    return Array.from(nextPageNumbers);
  }, [
    activePage,
    firstRenderedPage,
    renderRange.endPage,
    renderRange.startPage,
    renderedPageNumbers,
    visiblePageNumbers,
    virtualPageNumbers,
  ]);

  React.useEffect(() => {
    void loadPageMetrics(pageNumbersForMetrics);
  }, [loadPageMetrics, pageNumbersForMetrics]);

  const syncActivePage = React.useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport || !renderedPageNumbers.length) return;

    const viewportRect = viewport.getBoundingClientRect();
    const viewportCenter = viewportRect.top + viewportRect.height / 2;
    const nextVisiblePageNumbers = new Set<number>();
    let closestPage = renderedPageNumbers[0] ?? 1;
    let closestDistance = Number.POSITIVE_INFINITY;

    viewport
      .querySelectorAll<HTMLElement>("[data-pdf-viewer-page]")
      .forEach((pageElement) => {
        const pageNumber = Number(pageElement.dataset["pdfViewerPage"]);

        if (!pageNumber) return;

        const pageRect = pageElement.getBoundingClientRect();
        const pageCenter = pageRect.top + pageRect.height / 2;
        const distance = Math.abs(pageCenter - viewportCenter);

        if (
          pageRect.bottom > viewportRect.top &&
          pageRect.top < viewportRect.bottom
        ) {
          nextVisiblePageNumbers.add(pageNumber);
        }

        if (distance < closestDistance) {
          closestDistance = distance;
          closestPage = pageNumber;
        }
      });

    if (!nextVisiblePageNumbers.size) {
      nextVisiblePageNumbers.add(closestPage);
    }

    if (activePageRef.current !== closestPage) {
      setActivePage(closestPage);
      onActivePageChange?.(closestPage);
    }

    setVisiblePageNumbers((currentPageNumbers) =>
      areNumberSetsEqual(currentPageNumbers, nextVisiblePageNumbers)
        ? currentPageNumbers
        : nextVisiblePageNumbers,
    );
  }, [onActivePageChange, renderedPageNumbers]);

  React.useEffect(() => {
    const frameId = window.requestAnimationFrame(syncActivePage);

    return () => window.cancelAnimationFrame(frameId);
  }, [syncActivePage, virtualPageNumbersKey]);

  React.useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || !numPages) return;

    let frameId = 0;
    let idleTimeoutId = 0;
    const handleScroll = () => {
      const currentScrollTop = viewport.scrollTop;
      const currentTimestamp = performance.now();
      const previous = scrollTrackerRef.current;
      const delta = currentScrollTop - previous.scrollTop;
      const elapsed = Math.max(1, currentTimestamp - previous.timestamp);
      const speed = Math.abs(delta) / elapsed;
      const direction: PDFViewerScrollDirection =
        delta > 0 ? "forward" : delta < 0 ? "backward" : "none";
      const isFastScrolling = speed >= SCROLL_VELOCITY_PX_PER_MS;

      scrollTrackerRef.current = {
        scrollTop: currentScrollTop,
        timestamp: currentTimestamp,
      };

      if (direction !== "none") {
        setScrollState((currentState) =>
          currentState.direction === direction &&
          currentState.isFastScrolling === isFastScrolling
            ? currentState
            : { direction, isFastScrolling },
        );
      }

      window.clearTimeout(idleTimeoutId);
      idleTimeoutId = window.setTimeout(() => {
        setScrollState((currentState) =>
          currentState.direction === "none" && !currentState.isFastScrolling
            ? currentState
            : { direction: "none", isFastScrolling: false },
        );
      }, SCROLL_IDLE_TIMEOUT_MS);

      window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(syncActivePage);
    };

    scrollTrackerRef.current = {
      scrollTop: viewport.scrollTop,
      timestamp: performance.now(),
    };
    frameId = window.requestAnimationFrame(syncActivePage);
    viewport.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(idleTimeoutId);
      viewport.removeEventListener("scroll", handleScroll);
    };
  }, [numPages, syncActivePage]);

  React.useImperativeHandle(
    ref,
    () => ({
      scrollToPage: (pageNumber, options) => {
        const pageIndex = renderedPageNumbers.indexOf(pageNumber);
        if (pageIndex === -1) return;

        pageVirtualizer.scrollToIndex(pageIndex, {
          align: "start",
          behavior: options?.behavior ?? "auto",
        });
      },
      scrollToPageArea: (pageNumber, area, options) => {
        const viewport = viewportRef.current;
        const pageIndex = renderedPageNumbers.indexOf(pageNumber);
        const pageOffset = pageVirtualizer.getOffsetForIndex(
          pageIndex,
          "start",
        )?.[0];

        if (!viewport || pageIndex === -1 || pageOffset === undefined) return;

        const metrics = getPageMetrics(pageNumber);
        const rotationDelta = pageRotationDeltas.get(pageNumber) ?? 0;
        const effectiveRotation = normalizeRotation(
          metrics.rotation + rotationDelta,
        );
        const dimensions = getPageDimensions(metrics, effectiveRotation);
        const targetTop =
          pageOffset + (area.top / 100) * dimensions.height * zoom - 96;

        viewport.scrollTo({
          top: Math.max(0, targetTop),
          behavior: "smooth",
          ...options,
        });
      },
      getViewportElement: () => viewportRef.current,
    }),
    [
      getPageMetrics,
      pageRotationDeltas,
      pageVirtualizer,
      renderedPageNumbers,
      zoom,
    ],
  );

  const restoreWindowScroll = React.useCallback((scrollY: number) => {
    window.scrollTo({ top: scrollY });
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: scrollY });
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: scrollY });
      });
    });
    for (const delay of [0, 50, 150, 300] as const) {
      window.setTimeout(() => {
        window.scrollTo({ top: scrollY });
      }, delay);
    }
  }, []);

  const scrollToPage = React.useCallback(
    (pageNumber: number) => {
      const windowScrollY = thumbnailClickScrollYRef.current ?? window.scrollY;
      setActivePage(pageNumber);
      onActivePageChange?.(pageNumber);

      const pageIndex = renderedPageNumbers.indexOf(pageNumber);

      if (pageIndex === -1) {
        restoreWindowScroll(windowScrollY);
        return;
      }

      pageVirtualizer.scrollToIndex(pageIndex, {
        align: "start",
        behavior: "auto",
      });
      restoreWindowScroll(windowScrollY);
      window.setTimeout(() => {
        if (thumbnailClickScrollYRef.current === windowScrollY) {
          thumbnailClickScrollYRef.current = null;
        }
      }, 350);
    },
    [
      onActivePageChange,
      pageVirtualizer,
      renderedPageNumbers,
      restoreWindowScroll,
    ],
  );

  const preserveThumbScroll = React.useCallback(
    (event: React.PointerEvent | React.MouseEvent) => {
      event.preventDefault();

      if (thumbnailClickScrollYRef.current === null) {
        thumbnailClickScrollYRef.current = window.scrollY;
      }
    },
    [],
  );

  const scrollThumbnailIntoView = React.useCallback(() => {
    if (activePageIndex === -1) return;

    thumbnailVirtualizer.scrollToIndex(activePageIndex, {
      align: "center",
      behavior: "auto",
    });
  }, [activePageIndex, thumbnailVirtualizer]);

  React.useEffect(() => {
    const wasThumbnailSidebarVisible = wasThumbnailVisibleRef.current;
    wasThumbnailVisibleRef.current = thumbnailSidebarVisible;

    if (!thumbnailSidebarVisible || wasThumbnailSidebarVisible) return;

    const frameId = window.requestAnimationFrame(scrollThumbnailIntoView);

    return () => window.cancelAnimationFrame(frameId);
  }, [scrollThumbnailIntoView, thumbnailSidebarVisible]);

  const handleLoadStart = React.useCallback(() => {
    setIsDocumentLoading(true);
    setIsFirstPageRendering(true);
    setLoadError(false);
    setPdfDocument(null);
    pendingPageMetricsRef.current.clear();
    pageMetricsGenerationRef.current += 1;
    setNumPages(0);
    setActivePage(1);
    setPageMetrics(new Map());
    setPageRotationDeltas(new Map());
    setSettledPageNumbers(new Set());
    setLowResolutionPageNumbers(new Set());
    setVisiblePageNumbers(new Set([1]));
    setScrollState({ direction: "none", isFastScrolling: false });
    onActivePageChange?.(1);
    setSearchQuery("");
    setSearchDraft("");
    viewportRef.current?.scrollTo({ top: 0, left: 0 });
  }, [onActivePageChange]);

  const handleLoadSuccess = React.useCallback(
    async (pdf: PDFDocumentProxy) => {
      const nextNumPages = pdf.numPages;
      const nextGeneration = pageMetricsGenerationRef.current + 1;

      pageMetricsGenerationRef.current = nextGeneration;
      pendingPageMetricsRef.current.clear();
      const previous = pdfDocumentRef.current;
      pdfDocumentRef.current = pdf;
      if (previous && previous !== pdf) void destroyPdf(previous);
      setPdfDocument(pdf);
      setNumPages(nextNumPages);
      setIsFirstPageRendering(true);
      setSettledPageNumbers(new Set());
      setLowResolutionPageNumbers(new Set());
      setVisiblePageNumbers(new Set([1]));
      setLoadError(false);
      setActivePage(1);
      onActivePageChange?.(1);
      onDocumentLoadSuccess?.(nextNumPages);
      setSearchQuery("");
      setSearchDraft("");
      viewportRef.current?.scrollTo({ top: 0, left: 0 });

      try {
        const initialPageNumber = pageNumbers?.[0] ?? 1;
        const initialMetrics = await getPdfPageMetrics(pdf, initialPageNumber);

        if (nextGeneration === pageMetricsGenerationRef.current) {
          setPageMetrics(new Map([[initialPageNumber, initialMetrics]]));
        }
      } catch {
        setPageMetrics(new Map());
      } finally {
        setIsDocumentLoading(false);
      }
    },
    [onActivePageChange, onDocumentLoadSuccess, pageNumbers],
  );

  const handleLoadError = React.useCallback(() => {
    setIsDocumentLoading(false);
    setIsFirstPageRendering(false);
    setLoadError(true);
    setPdfDocument(null);
    pendingPageMetricsRef.current.clear();
    pageMetricsGenerationRef.current += 1;
    setNumPages(0);
    setPageMetrics(new Map());
    setPageRotationDeltas(new Map());
    setSettledPageNumbers(new Set());
    setLowResolutionPageNumbers(new Set());
    setVisiblePageNumbers(new Set([1]));
  }, []);

  const handlePageSettled = React.useCallback(
    (pageNumber: number, devicePixelRatioLimit: number) => {
      setSettledPageNumbers((currentPageNumbers) => {
        if (currentPageNumbers.has(pageNumber)) return currentPageNumbers;

        const nextPageNumbers = new Set(currentPageNumbers);
        nextPageNumbers.add(pageNumber);
        return nextPageNumbers;
      });
      setLowResolutionPageNumbers((currentPageNumbers) => {
        const isLowResolutionRender =
          devicePixelRatioLimit < MAX_DEVICE_PIXEL_RATIO;
        const alreadyLowResolution = currentPageNumbers.has(pageNumber);

        if (isLowResolutionRender && alreadyLowResolution) {
          return currentPageNumbers;
        }

        if (!isLowResolutionRender && !alreadyLowResolution) {
          return currentPageNumbers;
        }

        const nextPageNumbers = new Set(currentPageNumbers);

        if (isLowResolutionRender) {
          nextPageNumbers.add(pageNumber);
        } else {
          nextPageNumbers.delete(pageNumber);
        }

        return nextPageNumbers;
      });

      if (pageNumber === firstRenderedPage) {
        setIsFirstPageRendering(false);
      }
    },
    [firstRenderedPage],
  );

  React.useEffect(() => {
    setSettledPageNumbers(new Set());
    setLowResolutionPageNumbers(new Set());
    setVisiblePageNumbers(new Set([1]));
    setIsFirstPageRendering(Boolean(pdfFile));
  }, [pdfFile]);

  const rotateActivePage = React.useCallback(
    (rotationDelta: number) => {
      setPageRotationDeltas((currentRotations) => {
        const currentRotation = currentRotations.get(activePage) ?? 0;
        const nextRotation = normalizeRotation(currentRotation + rotationDelta);
        const nextRotations = new Map(currentRotations);

        if (nextRotation) {
          nextRotations.set(activePage, nextRotation);
        } else {
          nextRotations.delete(activePage);
        }

        return nextRotations;
      });
    },
    [activePage],
  );

  const handleDownload = React.useCallback(async () => {
    if (!pdfFile || isPreparingDownload) return;

    setIsPreparingDownload(true);

    try {
      await downloadRotatedPdf({
        file: pdfFile,
        fileName: resolvedDownloadFileName,
        pageRotationDeltas,
      });
    } catch (error) {
      console.error(error);
    } finally {
      setIsPreparingDownload(false);
    }
  }, [
    isPreparingDownload,
    pageRotationDeltas,
    pdfFile,
    resolvedDownloadFileName,
  ]);

  const handleUpload = React.useCallback(
    (file: File) => {
      setUploadedPdfFile(file);
      onPdfUpload?.(file);
    },
    [onPdfUpload],
  );

  return (
    <div
      data-slot="pdf-viewer"
      className={cn(
        "bg-background flex h-full max-h-full min-h-0 w-full flex-col overflow-hidden",
        className,
      )}
    >
      {showToolbar ? (
        <div className="bg-background flex min-h-12 flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <ViewerToolbarIconButton
              label="Toggle thumbnails"
              icon={<PanelLeft className="size-4" />}
              disabled={controlsDisabled}
              onClick={() => setSidebarOpen((open) => !open)}
            />
            <div className="text-primary text-sm whitespace-nowrap">
              Page {activePage} of {numPages || "-"}
            </div>
          </div>
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-1">
            {showRotateControls ? (
              <>
                <div className="flex flex-none items-center gap-1">
                  <ViewerToolbarIconButton
                    label="Rotate page counterclockwise"
                    icon={<RotateCw className="size-4 -scale-x-100" />}
                    disabled={controlsDisabled}
                    onClick={() => rotateActivePage(-90)}
                  />
                  <ViewerToolbarIconButton
                    label="Rotate page clockwise"
                    icon={<RotateCw className="size-4" />}
                    disabled={controlsDisabled}
                    onClick={() => rotateActivePage(90)}
                  />
                </div>
                <ViewerToolbarSeparator />
              </>
            ) : null}
            <ViewerToolbarZoomControls
              options={PDF_ZOOM_OPTIONS}
              zoom={zoom}
              onZoomChange={setZoom}
              disabled={controlsDisabled}
            />
            <ViewerToolbarSeparator />
            {showDownload ? (
              <>
                <ViewerToolbarIconButton
                  label="Download PDF"
                  icon={<Download className="size-4" />}
                  disabled={downloadDisabled}
                  loading={isPreparingDownload}
                  onClick={handleDownload}
                />
                <ViewerToolbarSeparator />
              </>
            ) : null}
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Search text"
                  disabled={controlsDisabled}
                  icon={<Search className="size-4" />}
                />
              </PopoverTrigger>
              <PopoverContent align="end" className="w-64">
                <SearchInput
                  value={searchDraft}
                  onValueChange={setSearchDraft}
                  onApply={() => setSearchQuery(searchDraft)}
                  onClear={() => {
                    setSearchDraft("");
                    setSearchQuery("");
                  }}
                />
              </PopoverContent>
            </Popover>
            {showUpload ? (
              <>
                <ViewerToolbarSeparator />
                <input
                  ref={uploadInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  aria-label="Upload PDF"
                  className="sr-only"
                  onChange={(event) => {
                    const nextFile = event.target.files?.[0];

                    if (nextFile) {
                      handleUpload(nextFile);
                      event.currentTarget.value = "";
                    }
                  }}
                />
                <ViewerToolbarIconButton
                  label="Upload PDF"
                  icon={<Upload className="size-4" />}
                  onClick={() => uploadInputRef.current?.click()}
                />
              </>
            ) : null}
            {toolbarActions ? (
              <>
                <ViewerToolbarSeparator />
                {toolbarActions}
              </>
            ) : null}
          </div>
        </div>
      ) : null}
      <div
        ref={viewerShellRef}
        className="bg-muted/30 relative flex min-h-0 flex-1 overflow-hidden"
      >
        {!hasPdfFile ? (
          <div className="bg-background text-muted-foreground absolute inset-0 z-20 grid place-items-center p-6 text-center text-sm">
            <div className="max-w-sm space-y-3">
              <div className="text-foreground font-medium">
                Upload a PDF to preview
              </div>
              <div>
                Pass a PDF URL with the <code>file</code> prop or use the upload
                control.
              </div>
            </div>
          </div>
        ) : null}
        {isLoading && !loadError ? (
          <PDFViewerLoadingSkeleton
            sidebarInline={sidebarInline}
            sidebarOpen={sidebarOpen}
          />
        ) : null}
        {loadError ? (
          <div className="bg-background text-muted-foreground absolute inset-0 z-20 grid place-items-center p-6 text-sm">
            Unable to load the PDF preview.
          </div>
        ) : null}
        {reactPdf && hasPdfFile ? (
          <reactPdf.Document
            file={pdfFile}
            {...(resolvedDocumentOptions !== undefined
              ? { options: resolvedDocumentOptions }
              : {})}
            className={cn(
              "flex h-full min-h-0 w-full flex-1",
              (isLoading || loadError) && "invisible",
            )}
            loading={null}
            error={null}
            onLoadStart={handleLoadStart}
            onLoadSuccess={handleLoadSuccess}
            onLoadError={handleLoadError}
            onItemClick={({ pageNumber }) => scrollToPage(pageNumber)}
          >
            <div className="flex h-full max-h-full min-h-0 w-full flex-1 overflow-hidden">
              <DocViewerThumbnailSidebar
                inline={sidebarInline}
                open={thumbnailSidebarVisible}
              >
                {thumbnailSidebarVisible ? (
                  <div
                    ref={thumbnailViewportRef}
                    className="h-full overflow-auto"
                  >
                    <div
                      className="relative"
                      style={{ height: thumbnailVirtualizer.getTotalSize() }}
                    >
                      {thumbnailVirtualizer
                        .getVirtualItems()
                        .map((virtualThumbnail) => {
                          const pageNumber =
                            renderedPageNumbers[virtualThumbnail.index];

                          if (!pageNumber) return null;

                          const metrics = getPageMetrics(pageNumber);
                          const rotationDelta =
                            pageRotationDeltas.get(pageNumber) ?? 0;
                          const effectiveRotation = normalizeRotation(
                            metrics.rotation + rotationDelta,
                          );
                          const thumbnailDimensions = getPageDimensions(
                            metrics,
                            effectiveRotation,
                          );
                          const thumbnailAspectRatio =
                            thumbnailDimensions.width /
                            thumbnailDimensions.height;

                          return (
                            <div
                              key={virtualThumbnail.key}
                              className="absolute top-0 right-4 left-4 flex justify-center contain-[layout_paint]"
                              style={{
                                transform: `translateY(${virtualThumbnail.start}px)`,
                              }}
                            >
                              <Button
                                data-pdf-viewer-thumbnail={pageNumber}
                                type="button"
                                variant="ghost"
                                size="sm"
                                className={cn(
                                  "hover:bg-sidebar-accent h-auto! w-full flex-col items-center gap-2 p-2 text-xs shadow-none",
                                  pageNumber === activePage
                                    ? "bg-sidebar-accent text-foreground"
                                    : "text-muted-foreground",
                                )}
                                text={
                                  <>
                                    <PDFSidebarThumbnail
                                      pageMetrics={metrics}
                                      pageNumber={pageNumber}
                                      reactPdf={reactPdf}
                                      rotation={rotationDelta}
                                      thumbnailAspectRatio={
                                        thumbnailAspectRatio
                                      }
                                    />
                                    {pageNumber}
                                  </>
                                }
                                onFocus={(event) => event.currentTarget.blur()}
                                onMouseDown={preserveThumbScroll}
                                onPointerDown={preserveThumbScroll}
                                onClick={() => scrollToPage(pageNumber)}
                              />
                            </div>
                          );
                        })}
                    </div>
                  </div>
                ) : null}
              </DocViewerThumbnailSidebar>
              <div
                ref={viewportRef}
                className={cn(
                  "h-full max-h-full min-h-0 min-w-0 flex-1 overflow-auto",
                  isFirstPageRendering && !loadError && "invisible",
                )}
              >
                <div
                  className="relative min-h-full min-w-full"
                  style={{
                    height: pageVirtualizer.getTotalSize(),
                    width: maxEstimatedPageWidth + PAGE_VIRTUALIZER_PADDING * 2,
                  }}
                >
                  {virtualPageItems.map((virtualPage) => {
                    const pageNumber = renderedPageNumbers[virtualPage.index];

                    if (!pageNumber) return null;

                    const metrics = getPageMetrics(pageNumber);
                    const rotationDelta =
                      pageRotationDeltas.get(pageNumber) ?? 0;
                    const effectiveRotation = normalizeRotation(
                      metrics.rotation + rotationDelta,
                    );
                    const dimensions = getPageDimensions(
                      metrics,
                      effectiveRotation,
                    );
                    const shouldRenderPage =
                      settledPageNumbers.has(pageNumber) ||
                      queuedPageNumbers.has(pageNumber);
                    const devicePixelRatioLimit =
                      (scrollState.isFastScrolling &&
                        !settledPageNumbers.has(pageNumber)) ||
                      lowResolutionPageNumbers.has(pageNumber)
                        ? 1
                        : MAX_DEVICE_PIXEL_RATIO;
                    const pageStyle = {
                      width: dimensions.width * zoom,
                      height: dimensions.height * zoom,
                    };
                    const pageSearchQuery =
                      searchQuery.trim() &&
                      Math.abs(pageNumber - activePage) <= 1
                        ? searchQuery
                        : "";

                    return (
                      <div
                        key={virtualPage.key}
                        className="absolute top-0 left-1/2 contain-[layout_paint]"
                        style={{
                          height: pageStyle.height,
                          transform: `translateX(-50%) translateY(${virtualPage.start}px)`,
                          width: pageStyle.width,
                        }}
                      >
                        <PDFViewerPage
                          devicePixelRatioLimit={devicePixelRatioLimit}
                          effectiveRotation={effectiveRotation}
                          reactPdf={reactPdf}
                          pageNumber={pageNumber}
                          pageStyle={pageStyle}
                          renderedPageWidth={pageStyle.width}
                          zoom={zoom}
                          shouldRenderPage={shouldRenderPage}
                          searchQuery={pageSearchQuery}
                          pageClassName={pageClassName}
                          renderPageOverlay={renderPageOverlay}
                          onPageSettled={handlePageSettled}
                          onPagePointerDown={onPagePointerDown}
                          onPagePointerMove={onPagePointerMove}
                          onPagePointerUp={onPagePointerUp}
                          onPagePointerCancel={onPagePointerCancel}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </reactPdf.Document>
        ) : null}
      </div>
    </div>
  );
}
