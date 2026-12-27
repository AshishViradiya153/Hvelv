"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  CustomFieldsForm,
  type CustomField,
} from "@/features/viewer/components/app/panels/CustomFieldsForm";
import {
  PdfHighlightOverlay,
  type HighlightMatch,
} from "@/features/viewer/components/app/viewer/viewers/pdf/PdfHighlightOverlay";
import { PageRenderer } from "@/features/viewer/components/app/viewer/viewers/pdf/PdfOuterZoomViewer/../PageRenderer";
import type { ZoomSearch } from "@/features/viewer/components/app/viewer/viewers/pdf/PdfOuterZoomViewer/search/useZoomSearch";
import type { PdfViewerPage } from "@/features/viewer/components/app/viewer/viewers/pdf/PdfOuterZoomViewer/types";
import { getPdfPageDisplaySize } from "@/features/viewer/shared/utils/display/getPdfPageDisplaySize.ts";

export interface PdfPagesListProps {
  pages: PdfViewerPage[];
  pageImagesMap: Map<number, string>;
  zoom: number;
  viewportWidth: number;
  currentPageNumber: number;
  onLinkClick: (href: string, pageNumber: number) => void;
  pdfPageCount: number;
  scrollContentWidthPx: number;
  pageBaseWidthScale: number;
  setPageScrollRef: (pageNumber: number, node: HTMLElement | null) => void;
  hasCustomFieldsPage: boolean;
  customFields: CustomField[] | null | undefined;
  viewId?: string | undefined;
  assetToken?: string | null | undefined;
  linkId: string;
  enableSearch: boolean;
  search: ZoomSearch;
}

export function PdfPagesList({
  pages,
  pageImagesMap,
  zoom,
  viewportWidth,
  currentPageNumber,
  onLinkClick,
  pdfPageCount,
  scrollContentWidthPx,
  pageBaseWidthScale,
  setPageScrollRef,
  hasCustomFieldsPage,
  customFields,
  viewId,
  assetToken,
  linkId,
  enableSearch,
  search,
}: PdfPagesListProps) {
  const PAGE_GAP_PX = 10;
  const PAGE_SIDE_PADDING_PX = 16;
  const TOP_OFFSET_PX = 8;
  const loadedRef = useRef<Set<number>>(new Set());
  const loadedFrameRef = useRef<number | null>(null);
  const [loadedPageNumbers, setLoadedPageNumbers] = useState<Set<number>>(
    () => new Set(),
  );

  const highlightsByPage = useMemo(() => {
    const grouped = new Map<number, HighlightMatch[]>();
    for (const match of search.highlightMatches) {
      const pageMatches = grouped.get(match.pageNumber);
      if (pageMatches) pageMatches.push(match);
      else grouped.set(match.pageNumber, [match]);
    }
    return grouped;
  }, [search.highlightMatches]);

  const noHighlights = useMemo(() => [] as HighlightMatch[], []);

  const markPageLoaded = useCallback((pageNumber: number) => {
    if (loadedRef.current.has(pageNumber)) return;
    loadedRef.current.add(pageNumber);
    if (loadedFrameRef.current !== null) return;
    loadedFrameRef.current = requestAnimationFrame(() => {
      loadedFrameRef.current = null;
      setLoadedPageNumbers(new Set(loadedRef.current));
    });
  }, []);

  useEffect(
    () => () => {
      if (loadedFrameRef.current !== null) {
        cancelAnimationFrame(loadedFrameRef.current);
      }
    },
    [],
  );

  return (
    <div
      className="box-border flex w-full flex-col items-center"
      style={{
        width: `${scrollContentWidthPx}px`,
        paddingTop: TOP_OFFSET_PX,
      }}
    >
      {pages.map((page) => {
        const pageImage = pageImagesMap.get(page.pageNumber);
        if (!pageImage) return null;

        const metaWidth = page.metadata?.width ?? 0;
        const { widthPx: displayWidthPx, heightPx: displayHeightPx } =
          getPdfPageDisplaySize({
            metaWidth,
            metaHeight: page.metadata?.height,
            viewportWidth,
            sidePaddingPx: PAGE_SIDE_PADDING_PX,
            zoom,
            baseWidthPx:
              metaWidth > 0 ? metaWidth * pageBaseWidthScale : undefined,
          });

        return (
          <div
            key={page.pageNumber}
            data-page-number={page.pageNumber}
            ref={(node) => setPageScrollRef(page.pageNumber, node)}
            className="box-border flex w-full flex-col items-center"
            style={{ paddingBottom: PAGE_GAP_PX }}
          >
            <PageRenderer
              page={page}
              pageImage={pageImage}
              linkId={linkId}
              displayWidthPx={displayWidthPx}
              displayHeightPx={displayHeightPx}
              onImageLoad={markPageLoaded}
              onLinkClick={onLinkClick}
              priority={Math.abs(page.pageNumber - currentPageNumber) <= 3}
              searchHighlightOverlay={
                enableSearch &&
                loadedPageNumbers.has(page.pageNumber) &&
                page.metadata ? (
                  <PdfHighlightOverlay
                    matches={
                      highlightsByPage.get(page.pageNumber) ?? noHighlights
                    }
                    currentPage={page.pageNumber}
                    pageMetadata={page.metadata}
                    imageWidth={displayWidthPx}
                    imageHeight={displayHeightPx}
                    className="pointer-events-none"
                  />
                ) : undefined
              }
            />
          </div>
        );
      })}
      {hasCustomFieldsPage && customFields && viewId && (
        <div
          data-page-number={pdfPageCount + 1}
          ref={(node) => setPageScrollRef(pdfPageCount + 1, node)}
          className="box-border flex w-full flex-col items-center"
          style={{ paddingBottom: PAGE_GAP_PX }}
        >
          <div
            className="flex w-full items-center justify-center"
            style={{ paddingTop: PAGE_SIDE_PADDING_PX }}
          >
            <CustomFieldsForm
              customFields={customFields}
              viewId={viewId}
              assetToken={assetToken}
              linkId={linkId}
              onComplete={() => {}}
            />
          </div>
        </div>
      )}
    </div>
  );
}
