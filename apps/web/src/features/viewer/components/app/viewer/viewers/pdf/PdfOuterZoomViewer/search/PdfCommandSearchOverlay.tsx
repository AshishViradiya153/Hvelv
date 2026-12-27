"use client";

import { PdfCommandSearch } from "@/features/viewer/components/app/viewer/viewers/pdf/PdfCommandSearch";
import type { PdfSearchMatch } from "@/features/viewer/hooks/pdf/usePdfSearch";

interface PdfSearchOverlayProps {
  enableSearch: boolean;
  handleCommandSearchClose?: (() => void) | null | undefined;
  onNavigateToMatchHandler?:
    ((match: PdfSearchMatch) => void) | null | undefined;
  isCommandSearchOpen: boolean;
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  searchMatches: PdfSearchMatch[];
  isSearching: boolean;
  documentName: string | null;
  currentMatchIndex: number;
  onCurrentMatchIndexChange: (index: number) => void;
}

export function PdfCommandSearchOverlay({
  enableSearch,
  handleCommandSearchClose,
  onNavigateToMatchHandler,
  isCommandSearchOpen,
  searchQuery,
  onSearchQueryChange,
  searchMatches,
  isSearching,
  documentName,
  currentMatchIndex,
  onCurrentMatchIndexChange,
}: PdfSearchOverlayProps) {
  if (!enableSearch || !handleCommandSearchClose || !onNavigateToMatchHandler) {
    return null;
  }

  return (
    <PdfCommandSearch
      isOpen={isCommandSearchOpen}
      onClose={handleCommandSearchClose}
      searchQuery={searchQuery}
      onSearchQueryChange={onSearchQueryChange}
      searchMatches={searchMatches}
      isSearching={isSearching}
      onNavigateToMatch={onNavigateToMatchHandler}
      documentName={documentName}
      currentMatchIndex={currentMatchIndex}
      onCurrentMatchIndexChange={onCurrentMatchIndexChange}
    />
  );
}
