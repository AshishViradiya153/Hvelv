"use client";

import { InlineSearchBar } from "@/components/common/InlineSearchBar";
import { NavigationButtons } from "@/features/viewer/components/app/chrome/nav/NavigationButtons";
import type { ZoomSearch } from "@/features/viewer/components/app/viewer/viewers/pdf/PdfOuterZoomViewer/search/useZoomSearch";

interface PdfNavigationControlsProps {
  currentPageNumber: number;
  maxPages: number;
  isLargeScreen: boolean;
  onPreviousPage: () => void;
  onNextPage: () => void;
  enableSearch: boolean;
  search: ZoomSearch;
}

export function PdfNavigationControls({
  currentPageNumber,
  maxPages,
  isLargeScreen,
  onPreviousPage,
  onNextPage,
  enableSearch,
  search,
}: PdfNavigationControlsProps) {
  return (
    <NavigationButtons
      currentPageNumber={currentPageNumber}
      maxPages={maxPages}
      placement={isLargeScreen ? "right-stack" : "bottom-dock"}
      navDirection="vertical"
      onPreviousPage={onPreviousPage}
      onNextPage={onNextPage}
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
            dock={!isLargeScreen}
          />
        ) : undefined
      }
    />
  );
}
