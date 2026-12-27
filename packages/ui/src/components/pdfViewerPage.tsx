"use client";

import * as React from "react";

import { cn } from "../lib/utils";
import {
  MAX_PDF_SEARCH_HIGHLIGHTS,
  type PDFViewerPageOverlayProps,
  type ReactPdfModule,
  type SearchHighlight,
} from "./pdfViewerModel";
import { useCappedDevicePixelRatio } from "./pdfViewerPageUtils";
import { Skeleton } from "./skeleton";

export function PDFViewerPage({
  devicePixelRatioLimit,
  effectiveRotation,
  reactPdf,
  pageNumber,
  pageStyle,
  renderedPageWidth,
  zoom,
  shouldRenderPage,
  searchQuery,
  pageClassName,
  renderPageOverlay,
  onPageSettled,
  onPagePointerDown,
  onPagePointerMove,
  onPagePointerUp,
  onPagePointerCancel,
}: {
  devicePixelRatioLimit: number;
  effectiveRotation: number;
  reactPdf: ReactPdfModule;
  pageNumber: number;
  pageStyle: React.CSSProperties & { width: number; height: number };
  renderedPageWidth: number;
  zoom: number;
  shouldRenderPage: boolean;
  searchQuery: string;
  pageClassName?: ((pageNumber: number) => string | undefined) | undefined;
  renderPageOverlay?:
    ((props: PDFViewerPageOverlayProps) => React.ReactNode) | undefined;
  onPageSettled: (pageNumber: number, devicePixelRatioLimit: number) => void;
  onPagePointerDown?:
    | ((event: React.PointerEvent<HTMLDivElement>, pageNumber: number) => void)
    | undefined;
  onPagePointerMove?:
    | ((event: React.PointerEvent<HTMLDivElement>, pageNumber: number) => void)
    | undefined;
  onPagePointerUp?:
    | ((event: React.PointerEvent<HTMLDivElement>, pageNumber: number) => void)
    | undefined;
  onPagePointerCancel?:
    | ((event: React.PointerEvent<HTMLDivElement>, pageNumber: number) => void)
    | undefined;
}) {
  const pageRef = React.useRef<HTMLDivElement>(null);
  const devicePixelRatio = useCappedDevicePixelRatio(devicePixelRatioLimit);
  const [searchHighlights, setSearchHighlights] = React.useState<
    SearchHighlight[]
  >([]);
  const hasSearchQuery = Boolean(searchQuery.trim());
  const clearSearchHighlights = React.useCallback(() => {
    setSearchHighlights((currentHighlights) =>
      currentHighlights.length ? [] : currentHighlights,
    );
  }, []);

  const updateSearchHighlights = React.useCallback(() => {
    const pageElement = pageRef.current;
    const query = searchQuery.trim().toLowerCase();

    if (!pageElement || !query) {
      clearSearchHighlights();
      return;
    }

    const textLayer = pageElement.querySelector<HTMLElement>(
      ".react-pdf__Page__textContent",
    );

    if (!textLayer) {
      clearSearchHighlights();
      return;
    }

    const pageRect = pageElement.getBoundingClientRect();
    const nextHighlights: SearchHighlight[] = [];

    const walker = document.createTreeWalker(
      textLayer,
      NodeFilter.SHOW_ELEMENT,
    );
    let span = walker.nextNode();
    let spanIndex = 0;
    spanLoop: while (
      span &&
      nextHighlights.length < MAX_PDF_SEARCH_HIGHLIGHTS
    ) {
      const element = span as HTMLElement;
      span = walker.nextNode();
      if (element.tagName !== "SPAN") continue;
      const index = spanIndex++;
      const textNode = Array.from(element.childNodes).find(
        (node): node is Text => node.nodeType === Node.TEXT_NODE,
      );
      const text = textNode?.textContent ?? "";
      const normalizedText = text.toLowerCase();
      let matchIndex = normalizedText.indexOf(query);

      while (
        textNode &&
        matchIndex !== -1 &&
        nextHighlights.length < MAX_PDF_SEARCH_HIGHLIGHTS
      ) {
        const range = document.createRange();
        range.setStart(textNode, matchIndex);
        range.setEnd(textNode, matchIndex + query.length);

        const rects = range.getClientRects();
        for (let rectIndex = 0; rectIndex < rects.length; rectIndex++) {
          const rect = rects[rectIndex];
          if (!rect || rect.width <= 0 || rect.height <= 0) continue;
          if (nextHighlights.length >= MAX_PDF_SEARCH_HIGHLIGHTS) {
            break spanLoop;
          }

          nextHighlights.push({
            id: `${pageNumber}-${index}-${matchIndex}-${rectIndex}`,
            left: rect.left - pageRect.left,
            top: rect.top - pageRect.top,
            width: rect.width,
            height: rect.height,
          });
        }

        matchIndex = normalizedText.indexOf(query, matchIndex + query.length);
      }
    }

    setSearchHighlights(nextHighlights);
  }, [clearSearchHighlights, pageNumber, searchQuery]);

  React.useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      if (!shouldRenderPage || !hasSearchQuery) {
        clearSearchHighlights();
        return;
      }
      updateSearchHighlights();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [
    clearSearchHighlights,
    hasSearchQuery,
    shouldRenderPage,
    updateSearchHighlights,
  ]);

  return (
    <div
      ref={pageRef}
      data-pdf-viewer-page={pageNumber}
      className={cn("relative", pageClassName?.(pageNumber))}
      style={pageStyle}
      onPointerDown={(event) => onPagePointerDown?.(event, pageNumber)}
      onPointerMove={(event) => onPagePointerMove?.(event, pageNumber)}
      onPointerUp={(event) => onPagePointerUp?.(event, pageNumber)}
      onPointerCancel={(event) => onPagePointerCancel?.(event, pageNumber)}
    >
      {shouldRenderPage ? (
        <>
          <reactPdf.Page
            pageNumber={pageNumber}
            width={renderedPageWidth}
            rotate={effectiveRotation}
            className="bg-background overflow-hidden border shadow-xs"
            renderAnnotationLayer={false}
            renderTextLayer
            devicePixelRatio={devicePixelRatio}
            loading={
              <Skeleton
                className="bg-background size-full border shadow-xs"
                style={pageStyle}
              />
            }
            onRenderSuccess={() =>
              onPageSettled(pageNumber, devicePixelRatioLimit)
            }
            onRenderTextLayerSuccess={updateSearchHighlights}
            onRenderError={() =>
              onPageSettled(pageNumber, devicePixelRatioLimit)
            }
          />
          {searchHighlights.length ? (
            <div className="pointer-events-none absolute inset-0 z-10">
              {searchHighlights.map((highlight) => (
                <div
                  key={highlight.id}
                  data-pdf-search-highlight
                  className="absolute rounded-[2px] bg-yellow-300/45 mix-blend-multiply ring-1 ring-yellow-500/20 dark:bg-yellow-300/35"
                  style={{
                    left: highlight.left,
                    top: highlight.top,
                    width: highlight.width,
                    height: highlight.height,
                  }}
                />
              ))}
            </div>
          ) : null}
        </>
      ) : (
        <Skeleton
          className="bg-background size-full border shadow-xs"
          style={pageStyle}
        />
      )}
      {renderPageOverlay?.({
        pageNumber,
        pageWidth: pageStyle.width,
        pageHeight: pageStyle.height,
        scale: zoom,
        rotation: effectiveRotation,
      })}
    </div>
  );
}
