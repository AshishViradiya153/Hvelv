"use client";

import { useMemo } from "react";
import { Trans } from "@lingui/react/macro";

import { cn } from "@hvelv/ui/lib/utils";

import { InlineSearchBar } from "@/components/common/InlineSearchBar";
import { LinksDrawer } from "@/features/viewer/components/app/chrome/nav/LinksDrawer";
import { NavigationButtons } from "@/features/viewer/components/app/chrome/nav/NavigationButtons";
import { AwayPoster } from "@/features/viewer/components/app/chrome/shell/boot/AwayPoster";
import { ScreenFencingGuard } from "@/features/viewer/components/app/chrome/shell/header/ScreenFencingGuard";
import { ViewerHeader } from "@/features/viewer/components/app/chrome/shell/header/ViewerHeader";
import { ViewerHeaderBadges } from "@/features/viewer/components/app/chrome/shell/header/ViewerHeaderBadges";
import { useViewerDownload } from "@/features/viewer/components/app/hooks/data/download/useViewerDownload";
import { PdfCommandSearch } from "@/features/viewer/components/app/viewer/viewers/pdf/PdfCommandSearch";
import { voidCallback } from "@/lib/utils/voidCallback";

import { withPdfPageGridAction } from "../PdfPageGrid";
import { SingleContent } from "./SingleContent";
import type { PdfSingleZoomViewerProps } from "./types";
import { useSingleLayout } from "./useSingleLayout";
import { useSingleLinks } from "./useSingleLinks";
import { useSinglePage } from "./useSinglePage";
import { useSinglePages } from "./useSinglePages";
import { useSingleSearch } from "./useSingleSearch";
import { useSingleViewport } from "./useSingleViewport";

export function PdfSingleZoomViewer({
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
}: PdfSingleZoomViewerProps) {
  const PAGE_SIDE_PADDING_PX = 16;
  const PAGE_GAP_PX = 10;

  const viewport = useSingleViewport({
    linkId,
    domain,
    domainKey,
    dataRoomId,
    guards,
    pagesLength: pages.length,
    isPreview,
  });

  const pdfPageCount = totalPages || pages.length;
  const hasCustomFieldsPage =
    !!customFields && customFields.length > 0 && !!viewId && !isPreview;
  const maxPages = pdfPageCount + (hasCustomFieldsPage ? 1 : 0);

  const page = useSinglePage({
    linkId,
    documentId,
    viewId,
    dataRoomId,
    versionNumber,
    isPreview,
    pdfPageCount,
    maxPages,
    hasCustomFieldsPage,
    containerRef: viewport.containerRef,
    ready: pages.length > 0,
  });

  const pageRecords = useSinglePages({
    pages,
    currentPage: page.currentPage,
    linkId,
  });

  const search = useSingleSearch({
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
    currentPage: page.currentPage,
    currentPageRecord: pageRecords.currentPageRecord,
    currentPageImage: pageRecords.currentPageImage,
    viewportSize: viewport.viewportSize,
    zoom: viewport.zoom,
    pageSidePaddingPx: PAGE_SIDE_PADDING_PX,
    navigateToPage: page.navigateToPage,
    scrollContainer: viewport.scrollContainer,
  });

  const links = useSingleLinks({
    pages,
    currentPage: page.currentPage,
    currentPageRecord: pageRecords.currentPageRecord,
    linkId,
    documentId,
    viewId,
    dataRoomId,
    versionNumber,
    isPreview,
    navigateToPage: page.navigateToPage,
  });

  const download = useViewerDownload({
    linkId,
    viewId,
    viewAssetToken: assetToken ?? undefined,
    documentId,
    allowDownload,
    isPreview,
    messages: {
      loading: viewport.messages.downloadingPdf,
      success: viewport.messages.pdfDownloaded,
      error: viewport.messages.failedDownloadPdf,
    },
  });

  const layout = useSingleLayout({
    currentPageRecord: pageRecords.currentPageRecord,
    viewportSize: viewport.viewportSize,
    zoom: viewport.zoom,
    pageSidePaddingPx: PAGE_SIDE_PADDING_PX,
    currentPage: page.currentPage,
    handleLinkClick: links.handleLinkClick,
    messages: viewport.messages,
    zoomIn: viewport.zoomIn,
    zoomOut: viewport.zoomOut,
    ZOOM_MIN: viewport.ZOOM_MIN,
    ZOOM_MAX: viewport.ZOOM_MAX,
    cmdKey: viewport.cmdKey,
    isFullscreen: viewport.isFullscreen,
    toggleFullscreen: voidCallback(viewport.toggleFullscreen),
    allowDownload: Boolean(allowDownload && viewId && documentId),
    isDownloading: download.isDownloading,
    handleDownload: download.handleDownload,
    hasLinks: links.hasLinks,
    onOpenLinks: () => links.setLinksOpen(true),
  });

  const headerActions = useMemo(
    () =>
      withPdfPageGridAction(layout.headerActions, {
        pages,
        currentPage: page.currentPage,
        onSelectPage: page.navigateToPage,
        linkId,
        label: viewport.messages.pages,
      }),
    [
      pages,
      page.currentPage,
      page.navigateToPage,
      linkId,
      layout.headerActions,
      viewport.messages.pages,
    ],
  );

  if (
    pages.length === 0 ||
    (!pageRecords.currentPageImage && !page.isCustomFieldsPage)
  ) {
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

  const {
    fullscreenRef: zoomFullscreenRef,
    navbar: zoomNavbar,
    zoom: zoomLevel,
    setContainerNode,
    blur: zoomBlur,
    viewportSize,
    messages: zoomMessages,
    isLargeScreen,
    blocked: zoomBlocked,
  } = viewport;
  const { currentPage } = page;

  return (
    <div ref={zoomFullscreenRef} className="flex h-full flex-col">
      <ViewerHeader
        navbar={zoomNavbar}
        actions={headerActions}
        badge={
          <ViewerHeaderBadges
            zoom={zoomLevel}
            currentPage={currentPage}
            totalPages={maxPages}
          />
        }
      />

      <div
        className={cn("relative flex flex-1 overflow-hidden", "bg-background")}
      >
        <div
          ref={setContainerNode}
          className={cn("h-full w-full overflow-auto", zoomBlur)}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
        >
          <div
            className="flex min-h-full min-w-full items-center justify-center"
            style={{
              width: `${Math.max(viewportSize.width, layout.displayWidthPx + PAGE_SIDE_PADDING_PX * 2)}px`,
              height: `${Math.max(viewportSize.height, layout.displayHeightPx + PAGE_SIDE_PADDING_PX + PAGE_GAP_PX)}px`,
              paddingTop: `${PAGE_SIDE_PADDING_PX}px`,
              paddingBottom: `${PAGE_GAP_PX}px`,
              paddingLeft: `${PAGE_SIDE_PADDING_PX}px`,
              paddingRight: `${PAGE_SIDE_PADDING_PX}px`,
            }}
          >
            {page.isCustomFieldsPage || pageRecords.currentPageImage ? (
              <SingleContent
                isCustomFieldsPage={page.isCustomFieldsPage}
                customFields={customFields}
                viewId={viewId}
                assetToken={assetToken}
                linkId={linkId}
                currentPageImage={pageRecords.currentPageImage}
                currentPage={currentPage}
                displayWidthPx={layout.displayWidthPx}
                displayHeightPx={layout.displayHeightPx}
                enableSearch={enableSearch}
                highlightMatches={search.highlightMatches}
                pageMetadata={pageRecords.currentPageRecord?.metadata}
                errorTitle={zoomMessages.thisPdfCouldntLoad}
                errorDescription={zoomMessages.loadContentDescription}
                onLoadedChange={search.setImageLoaded}
                hasPageLinks={
                  pageRecords.currentPageRecord?.pageLinks !== undefined &&
                  pageRecords.currentPageRecord.pageLinks.length > 0
                }
                pageLinkAreas={layout.pageLinkAreas}
              />
            ) : null}
          </div>
        </div>

        <NavigationButtons
          currentPageNumber={page.currentPage}
          maxPages={maxPages}
          placement="bottom-dock"
          navDirection="horizontal"
          onPreviousPage={page.handlePreviousPage}
          onNextPage={page.handleNextPage}
          showPageIndicator={!isLargeScreen}
          showTooltips={isLargeScreen}
          searchActive={enableSearch && search.isSearchExpanded}
          searchSlot={
            enableSearch ? (
              <InlineSearchBar
                query={search.searchQuery}
                onQueryChange={search.setSearchQuery}
                onSearch={search.performSearch}
                isSearching={search.isSearching}
                totalMatches={search.searchMatches.length}
                currentMatchIndex={search.currentMatchIndex}
                onNextMatch={search.handleNextMatch}
                onPreviousMatch={search.handlePreviousMatch}
                onOpenCommandSearch={() => search.setIsCommandSearchOpen(true)}
                forceExpanded={isLargeScreen && search.searchQuery.length > 0}
                onClose={search.handleSearchClose}
                onExpandedChange={search.setIsSearchExpanded}
                dock
              />
            ) : undefined
          }
        />
      </div>

      <LinksDrawer
        isOpen={links.isLinksOpen}
        onOpenChange={links.setLinksOpen}
        linksFilter={links.linksFilter}
        onFilterChange={links.setLinksFilter}
        currentPageNumber={page.currentPage}
        currentPageLinks={links.currentPageLinks}
        allLinks={links.allLinks}
        displayedLinks={links.displayedLinks}
        onLinkClick={links.handleLinkClick}
        getLinkDisplayText={links.getLinkDisplayText}
      />

      <AwayPoster
        isVisible={page.isInactive}
        inactivityThreshold={60000}
        inactiveSince={page.inactiveSince}
        onDismiss={page.updateActivity}
      />
      <ScreenFencingGuard blocked={zoomBlocked} />

      {enableSearch &&
        search.handleCommandSearchClose &&
        search.onNavigateToMatchHandler && (
          <PdfCommandSearch
            isOpen={search.isCommandSearchOpen}
            onClose={search.handleCommandSearchClose}
            searchQuery={search.searchQuery}
            onSearchQueryChange={search.handleSearchQueryChange}
            searchMatches={search.searchMatches}
            isSearching={search.isSearching}
            onNavigateToMatch={search.onNavigateToMatchHandler}
            documentName={null}
            currentMatchIndex={search.currentMatchIndex}
            onCurrentMatchIndexChange={search.setCurrentMatchIndex}
          />
        )}
    </div>
  );
}

export type { PdfSingleZoomViewerProps, PdfPage } from "./types";
