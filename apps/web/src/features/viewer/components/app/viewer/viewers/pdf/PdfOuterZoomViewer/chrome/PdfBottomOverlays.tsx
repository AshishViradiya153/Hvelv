"use client";

import { LinksDrawer } from "@/features/viewer/components/app/chrome/nav/LinksDrawer";
import { AwayPoster } from "@/features/viewer/components/app/chrome/shell/boot/AwayPoster";
import { ScreenFencingGuard } from "@/features/viewer/components/app/chrome/shell/header/ScreenFencingGuard";
import type { ZoomPage } from "@/features/viewer/components/app/viewer/viewers/pdf/PdfOuterZoomViewer/pages/useZoomPage";
import { PdfCommandSearchOverlay } from "@/features/viewer/components/app/viewer/viewers/pdf/PdfOuterZoomViewer/search/PdfCommandSearchOverlay";
import type { ZoomSearch } from "@/features/viewer/components/app/viewer/viewers/pdf/PdfOuterZoomViewer/search/useZoomSearch";
import type { ZoomLinks } from "@/features/viewer/components/app/viewer/viewers/pdf/PdfOuterZoomViewer/tracking/useZoomLinks";

interface PdfBottomOverlaysProps {
  currentPageNumber: number;
  enableSearch: boolean;
  blocked: boolean;
  links: ZoomLinks;
  search: ZoomSearch;
  tracking: ZoomPage;
}

export function PdfBottomOverlays({
  currentPageNumber,
  enableSearch,
  blocked,
  links,
  search,
  tracking,
}: PdfBottomOverlaysProps) {
  return (
    <>
      <LinksDrawer
        isOpen={links.isLinksOpen}
        onOpenChange={links.setLinksOpen}
        linksFilter={links.linksFilter}
        onFilterChange={links.setLinksFilter}
        currentPageNumber={currentPageNumber}
        currentPageLinks={links.currentPageLinks}
        allLinks={links.allLinks}
        displayedLinks={links.displayedLinks}
        onLinkClick={links.handleLinkClick}
        getLinkDisplayText={links.getLinkDisplayText}
      />
      <AwayPoster
        isVisible={tracking.isInactive}
        inactivityThreshold={60000}
        inactiveSince={tracking.inactiveSince}
        onDismiss={tracking.updateActivity}
      />
      <ScreenFencingGuard blocked={blocked} />

      <PdfCommandSearchOverlay
        enableSearch={enableSearch}
        handleCommandSearchClose={search.handleCommandSearchClose}
        onNavigateToMatchHandler={search.onNavigateToMatchHandler}
        isCommandSearchOpen={search.isCommandSearchOpen}
        searchQuery={search.searchQuery}
        onSearchQueryChange={search.handleSearchQueryChange}
        searchMatches={search.searchMatches}
        isSearching={search.isSearching}
        documentName={null}
        currentMatchIndex={search.currentMatchIndex}
        onCurrentMatchIndexChange={search.setCurrentMatchIndex}
      />
    </>
  );
}
