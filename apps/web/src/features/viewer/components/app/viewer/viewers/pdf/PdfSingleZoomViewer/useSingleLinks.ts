"use client";

import { useCallback, useState } from "react";

import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import { useLinks } from "@/features/viewer/components/app/hooks/data/useLinks";
import { usePdfLinkClickHandler } from "@/features/viewer/hooks/links/usePdfLinkClickHandler";
import { isExternalHttpUrl } from "@/features/viewer/shared/utils/links/pdfLinkTarget";

import type { PdfPage } from "./types";

interface SingleLinksOptions {
  pages: PdfPage[];
  currentPage: number;
  currentPageRecord: PdfPage | null;
  linkId: string;
  documentId: string;
  viewId?: string | undefined;
  dataRoomId?: string | undefined;
  versionNumber?: number | undefined;
  isPreview?: boolean | undefined;
  navigateToPage: (pageNumber: number) => void;
}

export function useSingleLinks({
  pages,
  currentPage,
  currentPageRecord,
  linkId,
  documentId,
  viewId,
  dataRoomId,
  versionNumber,
  isPreview = false,
  navigateToPage,
}: SingleLinksOptions) {
  const [isLinksOpen, setLinksOpen] = useState(false);
  const [linksFilter, setLinksFilter] = useState<"all" | "current">("current");

  useKeyboardShortcut(
    ["meta+l", "ctrl+l"],
    () => {
      if (
        pages.some((page) =>
          page.pageLinks?.some((link) => isExternalHttpUrl(link.href)),
        )
      ) {
        setLinksOpen((prev) => !prev);
      }
    },
    { enabled: true },
  );

  const closeLinksSheet = useCallback(() => setLinksOpen(false), []);

  const handleLinkClick = usePdfLinkClickHandler({
    currentPageNumber: currentPage,
    navigateToPage,
    onCloseLinksSheet: closeLinksSheet,
    linkId,
    viewId,
    documentId,
    dataRoomId,
    versionNumber,
    isPreview,
  });

  const {
    allLinks,
    currentPageLinks,
    displayedLinks,
    getLinkDisplayText,
    hasLinks,
  } = useLinks(pages, currentPage, currentPageRecord, linksFilter);

  return {
    isLinksOpen,
    setLinksOpen,
    linksFilter,
    setLinksFilter,
    handleLinkClick,
    allLinks,
    currentPageLinks,
    displayedLinks,
    getLinkDisplayText,
    hasLinks,
  };
}
