"use client";

import { useCallback, useState } from "react";

import { useLinks } from "@/features/viewer/components/app/hooks/data/useLinks";
import type { PdfViewerPage } from "@/features/viewer/components/app/viewer/viewers/pdf/PdfOuterZoomViewer/types";
import { usePdfLinkClickHandler } from "@/features/viewer/hooks/links/usePdfLinkClickHandler";

interface ZoomLinksOptions {
  pages: PdfViewerPage[];
  currentPageNumber: number;
  currentPage: PdfViewerPage | null;
  scrollToPageNumber: (
    pageNumber: number,
    behavior?: "auto" | "smooth",
  ) => void;
  linkId: string;
  viewId?: string | undefined;
  documentId?: string | undefined;
  dataRoomId?: string | undefined;
  versionNumber?: number | undefined;
  isPreview: boolean;
}

export function useZoomLinks({
  pages,
  currentPageNumber,
  currentPage,
  scrollToPageNumber,
  linkId,
  viewId,
  documentId,
  dataRoomId,
  versionNumber,
  isPreview,
}: ZoomLinksOptions) {
  const [isLinksOpen, setLinksOpen] = useState(false);
  const [linksFilter, setLinksFilter] = useState<"all" | "current">("current");

  const {
    allLinks,
    currentPageLinks,
    displayedLinks,
    getLinkDisplayText,
    hasLinks,
  } = useLinks(pages, currentPageNumber, currentPage, linksFilter);

  const closeLinksSheet = useCallback(() => setLinksOpen(false), []);
  const navigateToPage = useCallback(
    (pageNumber: number) => scrollToPageNumber(pageNumber, "smooth"),
    [scrollToPageNumber],
  );

  const handleLinkClick = usePdfLinkClickHandler({
    currentPageNumber,
    navigateToPage,
    onCloseLinksSheet: closeLinksSheet,
    linkId,
    viewId,
    documentId,
    dataRoomId,
    versionNumber,
    isPreview,
  });

  return {
    isLinksOpen,
    setLinksOpen,
    linksFilter,
    setLinksFilter,
    allLinks,
    currentPageLinks,
    displayedLinks,
    getLinkDisplayText,
    hasLinks,
    handleLinkClick,
  };
}

export type ZoomLinks = ReturnType<typeof useZoomLinks>;
