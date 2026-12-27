"use client";

import { useMemo } from "react";

import { contentWidth } from "@hvelv/ui/lib/viewerSize";

import type { CustomField } from "@/features/viewer/components/app/panels/CustomFieldsForm";
import type { PdfViewerPage } from "@/features/viewer/components/app/viewer/viewers/pdf/PdfOuterZoomViewer/types";
import { pageAssetUrl } from "@/features/viewer/shared/view/analytics/pageOneUrl.ts";

interface ZoomLayoutOptions {
  pages: PdfViewerPage[];
  totalPages?: number | undefined;
  customFields?: CustomField[] | null | undefined;
  viewId?: string | undefined;
  isPreview: boolean;
  viewportWidth: number;
  zoom: number;
}

export function useZoomLayout({
  pages,
  totalPages,
  customFields,
  viewId,
  isPreview,
  viewportWidth,
  zoom,
}: ZoomLayoutOptions) {
  const PAGE_SIDE_PADDING_PX = 16;

  const pageImagesMap = useMemo(() => {
    if (pages.length === 0) return new Map<number, string>();
    const map = new Map<number, string>();
    pages.forEach((page) => {
      const imageUrl = pageAssetUrl(page);
      if (imageUrl) map.set(page.pageNumber, imageUrl);
    });
    return map;
  }, [pages]);

  type PageType = NonNullable<typeof pages>[0];
  const pagesMap = useMemo(() => {
    if (pages.length === 0) return new Map<number, PageType>();
    const map = new Map<number, PageType>();
    pages.forEach((page) => {
      map.set(page.pageNumber, page);
    });
    return map;
  }, [pages]);

  const pdfPageCount = totalPages || pages.length;

  const hasCustomFieldsPage =
    !!customFields && customFields.length > 0 && !!viewId && !isPreview;

  const fitWidthPx = contentWidth(viewportWidth, PAGE_SIDE_PADDING_PX);

  const maxMetaWidth = useMemo(() => {
    let max = 0;
    for (const page of pages) {
      const width = page.metadata?.width ?? 0;
      if (width > max) max = width;
    }
    return max;
  }, [pages]);

  const pageBaseWidthScale = useMemo(() => {
    if (maxMetaWidth <= 0) return 1;
    return Math.min(1, fitWidthPx / maxMetaWidth);
  }, [fitWidthPx, maxMetaWidth]);

  const maxBasePageWidthPx =
    maxMetaWidth > 0 ? maxMetaWidth * pageBaseWidthScale : fitWidthPx;

  const scrollContentWidthPx = useMemo(() => {
    const maxDisplayWidthPx = maxBasePageWidthPx * zoom;
    return Math.ceil(
      Math.max(viewportWidth, maxDisplayWidthPx + PAGE_SIDE_PADDING_PX * 2),
    );
  }, [maxBasePageWidthPx, zoom, viewportWidth, PAGE_SIDE_PADDING_PX]);

  return {
    pageImagesMap,
    pagesMap,
    pdfPageCount,
    hasCustomFieldsPage,
    scrollContentWidthPx,
    pageBaseWidthScale,
  };
}
