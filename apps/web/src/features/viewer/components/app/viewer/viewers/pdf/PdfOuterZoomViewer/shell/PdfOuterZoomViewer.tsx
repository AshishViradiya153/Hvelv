"use client";

import { useMemo, useRef } from "react";
import { Trans } from "@lingui/react/macro";

import { useMediaQuery } from "@hvelv/ui/hooks/useMediaQuery";

import { useScreenFencing } from "@/features/viewer/components/app/_hooks/useScreenFencing";
import { useViewerDownload } from "@/features/viewer/components/app/hooks/data/download/useViewerDownload";
import { useViewport } from "@/features/viewer/components/app/hooks/data/useViewport";
import { useViewerNavbar } from "@/features/viewer/components/app/hooks/nav/useViewerNavbar";
import type { CustomField } from "@/features/viewer/components/app/panels/CustomFieldsForm";
import { withPdfPageGridAction } from "@/features/viewer/components/app/viewer/viewers/pdf/PdfOuterZoomViewer/../PdfPageGrid";
import { PdfBottomOverlays } from "@/features/viewer/components/app/viewer/viewers/pdf/PdfOuterZoomViewer/chrome/PdfBottomOverlays";
import { PdfHeader } from "@/features/viewer/components/app/viewer/viewers/pdf/PdfOuterZoomViewer/chrome/PdfHeader";
import { PdfScrollArea } from "@/features/viewer/components/app/viewer/viewers/pdf/PdfOuterZoomViewer/pages/PdfScrollArea";
import { useZoomPage } from "@/features/viewer/components/app/viewer/viewers/pdf/PdfOuterZoomViewer/pages/useZoomPage";
import { useZoomPageNavigation } from "@/features/viewer/components/app/viewer/viewers/pdf/PdfOuterZoomViewer/pages/useZoomPageNavigation";
import { useZoomSearch } from "@/features/viewer/components/app/viewer/viewers/pdf/PdfOuterZoomViewer/search/useZoomSearch";
import { useZoomToolbar } from "@/features/viewer/components/app/viewer/viewers/pdf/PdfOuterZoomViewer/toolbar/useZoomToolbar";
import { useZoomLinks } from "@/features/viewer/components/app/viewer/viewers/pdf/PdfOuterZoomViewer/tracking/useZoomLinks";
import type { PdfViewerPage } from "@/features/viewer/components/app/viewer/viewers/pdf/PdfOuterZoomViewer/types";
import { useFullscreen } from "@/features/viewer/hooks/zoom/useFullscreen";
import { voidCallback } from "@/lib/utils/voidCallback";

import { useZoomGestures } from "./useZoomGestures";
import { useZoomLayout } from "./useZoomLayout";

const LARGE_SCREEN_QUERY = "(min-width: 768px)";

interface PdfOuterZoomViewerProps {
  pages: PdfViewerPage[];
  totalPages?: number | undefined;
  allowDownload?: boolean | undefined;
  guards?: boolean | undefined;
  enableSearch?: boolean | undefined;
  linkId: string;
  documentId: string;
  viewId?: string | undefined;
  viewerId?: string | null | undefined;
  assetToken?: string | null | undefined;
  previewToken?: string | null | undefined;
  dataRoomId?: string | undefined;
  versionNumber?: number | undefined;
  isPreview?: boolean | undefined;
  domain?: string | null | undefined;
  domainKey?: string | null | undefined;
  customFields?: CustomField[] | null | undefined;
  enableAgreement?: boolean | undefined;
  agreementDocumentId?: string | null | undefined;
}

export function PdfOuterZoomViewer({
  pages,
  totalPages,
  allowDownload = false,
  guards = false,
  enableSearch = false,
  linkId,
  documentId,
  viewId,
  assetToken,
  previewToken,
  dataRoomId,
  versionNumber,
  isPreview = false,
  domain,
  domainKey,
  customFields,
}: PdfOuterZoomViewerProps) {
  const navbar = useViewerNavbar({
    linkId,
    domain,
    domainKey,
    dataRoomId,
    isPreview,
    includeAskQuestion: false,
  });
  const { messages } = navbar;

  const isLargeScreen = useMediaQuery(LARGE_SCREEN_QUERY);

  const { blur, blocked } = useScreenFencing(guards);

  const fullscreenRef = useRef<HTMLDivElement>(null);
  const { isFullscreen, toggleFullscreen, fullscreenBlocked } =
    useFullscreen(fullscreenRef);

  const {
    parentRef,
    setParentRef,
    viewportHeight,
    viewportWidth,
    scrollContainer,
  } = useViewport();

  const { zoom, zoomIn, zoomOut, ZOOM_MIN, ZOOM_MAX, cmdKey } = useZoomGestures(
    {
      parentRef,
      scrollContainer,
      pageCount: pages.length,
    },
  );

  const layout = useZoomLayout({
    pages,
    totalPages,
    customFields,
    viewId,
    isPreview,
    viewportWidth,
    zoom,
  });

  const currentPage = useZoomPage({
    pages,
    pagesMap: layout.pagesMap,
    pdfPageCount: layout.pdfPageCount,
    scrollContainer,
    viewId,
    isPreview,
    documentId,
    linkId,
    dataRoomId,
    versionNumber,
    ready: pages.length > 0,
  });

  const maxPages = layout.pdfPageCount + (layout.hasCustomFieldsPage ? 1 : 0);

  const navigation = useZoomPageNavigation({
    parentRef,
    scrollContainer,
    isFullscreen,
    currentPageNumber: currentPage.currentPageNumber,
    pageNumberRef: currentPage.pageNumberRef,
    isFullscreenTransitionRef: currentPage.isFullscreenTransitionRef,
    maxPages,
  });

  const search = useZoomSearch({
    enableSearch,
    documentId,
    linkId,
    viewId,
    assetToken,
    previewToken,
    versionNumber,
    currentPageNumber: currentPage.currentPageNumber,
    currentPageRecord: currentPage.currentPage,
    viewportWidth,
    viewportHeight,
    zoom,
    pageSidePaddingPx: 16,
    scrollToPageNumber: navigation.scrollToPageNumber,
    scrollToPosition: navigation.scrollToPosition,
    scrollContainerRef: parentRef,
    pagesMap: layout.pagesMap,
    pageBaseWidthScale: layout.pageBaseWidthScale,
  });

  const download = useViewerDownload({
    linkId,
    viewId,
    viewAssetToken: assetToken ?? undefined,
    documentId,
    allowDownload,
    isPreview,
    messages: {
      loading: messages.downloadingPdf,
      success: messages.pdfDownloaded,
      error: messages.failedDownloadPdf,
    },
  });

  const links = useZoomLinks({
    pages,
    currentPageNumber: currentPage.currentPageNumber,
    currentPage: currentPage.currentPage,
    scrollToPageNumber: navigation.scrollToPageNumber,
    linkId,
    viewId,
    documentId,
    dataRoomId,
    versionNumber,
    isPreview,
  });

  const toolbar = useZoomToolbar({
    zoomIn,
    zoomOut,
    zoom,
    zoomMin: ZOOM_MIN,
    zoomMax: ZOOM_MAX,
    cmdKey,
    isFullscreen,
    fullscreenBlocked,
    toggleFullscreen: voidCallback(toggleFullscreen),
    messages,
    allowDownload,
    onDownload: download.handleDownload,
    isDownloading: download.isDownloading,
    hasLinks: links.hasLinks,
    onOpenLinks: () => links.setLinksOpen(true),
  });

  const headerActions = useMemo(
    () =>
      withPdfPageGridAction(toolbar.headerActions, {
        pages,
        currentPage: currentPage.currentPageNumber,
        onSelectPage: navigation.scrollToPageNumber,
        linkId,
        label: messages.pages,
      }),
    [
      pages,
      currentPage.currentPageNumber,
      navigation.scrollToPageNumber,
      linkId,
      toolbar.headerActions,
      messages.pages,
    ],
  );

  if (pages.length === 0) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <p className="text-inherit opacity-80">
            <Trans>No pages available</Trans>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div ref={fullscreenRef} className="flex h-full flex-col">
      <PdfHeader
        navbar={navbar}
        actions={headerActions}
        zoom={zoom}
        currentPageNumber={currentPage.currentPageNumber}
        totalPages={maxPages}
      />

      <PdfScrollArea
        blur={blur}
        setParentRef={setParentRef}
        pages={pages}
        pageImagesMap={layout.pageImagesMap}
        zoom={zoom}
        viewportWidth={viewportWidth}
        currentPageNumber={currentPage.currentPageNumber}
        onLinkClick={links.handleLinkClick}
        pdfPageCount={layout.pdfPageCount}
        scrollContentWidthPx={layout.scrollContentWidthPx}
        pageBaseWidthScale={layout.pageBaseWidthScale}
        setPageScrollRef={navigation.setPageScrollRef}
        hasCustomFieldsPage={layout.hasCustomFieldsPage}
        customFields={customFields}
        viewId={viewId}
        assetToken={assetToken}
        linkId={linkId}
        enableSearch={enableSearch}
        maxPages={maxPages}
        isLargeScreen={isLargeScreen}
        onPreviousPage={navigation.handlePreviousPage}
        onNextPage={navigation.handleNextPage}
        search={search}
      />

      <PdfBottomOverlays
        currentPageNumber={currentPage.currentPageNumber}
        enableSearch={enableSearch}
        blocked={blocked}
        links={links}
        search={search}
        tracking={currentPage}
      />
    </div>
  );
}
