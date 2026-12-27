"use client";

import { useMemo } from "react";

import {
  toPageImageEntries,
  usePreloadPageImages,
} from "@/features/viewer/hooks/load/usePreloadPageImages";
import { pageAssetUrl } from "@/features/viewer/shared/view/analytics/pageOneUrl.ts";

import type { PdfPage } from "./types";

interface SinglePagesOptions {
  pages: PdfPage[];
  currentPage: number;
  linkId?: string | null | undefined;
}

export function useSinglePages({
  pages,
  currentPage,
  linkId,
}: SinglePagesOptions) {
  const pageImagesMap = useMemo(() => {
    const map = new Map<number, string>();
    pages.forEach((page) => {
      const imageUrl = pageAssetUrl(page);
      if (imageUrl) map.set(page.pageNumber, imageUrl);
    });
    return map;
  }, [pages]);

  const pageImageEntries = useMemo(() => toPageImageEntries(pages), [pages]);
  usePreloadPageImages(pageImageEntries, currentPage, {
    concurrency: 3,
    radius: 3,
    linkId,
  });

  const pagesMap = useMemo(() => {
    const map = new Map<number, PdfPage>();
    pages.forEach((page) => {
      map.set(page.pageNumber, page);
    });
    return map;
  }, [pages]);

  const currentPageRecord = useMemo(() => {
    if (!pagesMap.size) return null;
    return pagesMap.get(currentPage) || null;
  }, [pagesMap, currentPage]);

  const currentPageImage = useMemo(() => {
    return pageImagesMap.get(currentPage) || null;
  }, [pageImagesMap, currentPage]);

  return {
    pageImagesMap,
    pagesMap,
    currentPageRecord,
    currentPageImage,
  };
}
