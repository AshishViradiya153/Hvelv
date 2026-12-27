"use client";

import { useLingui } from "@lingui/react/macro";

import {
  Command,
  CommandInput,
  CommandList,
} from "@hvelv/ui/components/command";

import { CommandDialog } from "@/components/common/CommandDialog";
import type { PdfSearchMatch } from "@/features/viewer/hooks/pdf/usePdfSearch";
import { MAX_QUERY_LENGTH } from "@/lib/pdf/searchTypes";

import { SearchResults } from "./SearchResults";
import { usePdfSearchMatchGroups } from "./usePdfSearchMatchGroups";
import { usePdfSearchNavigation } from "./usePdfSearchNavigation";

interface PdfCommandSearchProps {
  isOpen: boolean;
  onClose: () => void;
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  searchMatches: PdfSearchMatch[];
  isSearching?: boolean | undefined;
  onNavigateToMatch: (
    match: PdfSearchMatch,
    options?: { intent?: "preview" | "select" | undefined },
  ) => void;
  documentName?: string | null | undefined;
  container?: HTMLElement | undefined;
  currentMatchIndex?: number | undefined;
  onCurrentMatchIndexChange?: ((index: number) => void) | undefined;
}

export function PdfCommandSearch({
  isOpen,
  onClose,
  searchQuery,
  onSearchQueryChange,
  searchMatches,
  isSearching = false,
  onNavigateToMatch,
  documentName,
  container,
  currentMatchIndex: externalCurrentMatchIndex,
  onCurrentMatchIndexChange,
}: PdfCommandSearchProps) {
  const { t } = useLingui();
  const { matchesByPage, sortedPages, pageStartIndices, flattenedMatches } =
    usePdfSearchMatchGroups(searchMatches);

  const { currentMatchIndex, handleSelect } = usePdfSearchNavigation({
    isOpen,
    onClose,
    searchMatches,
    flattenedMatches,
    externalCurrentMatchIndex,
    onCurrentMatchIndexChange,
    onNavigateToMatch,
  });

  return (
    <CommandDialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      title={t`Search Document`}
      description={
        documentName
          ? t`Search in ${documentName}`
          : t`Search for text in the document`
      }
      className="max-w-2xl"
      showCloseButton={false}
      container={container}
    >
      <CommandInput
        placeholder={t`Search document... (min 3 characters)`}
        value={searchQuery}
        maxLength={MAX_QUERY_LENGTH}
        onValueChange={onSearchQueryChange}
        autoFocus
      />

      <Command shouldFilter={false} className="rounded-t-none">
        <CommandList>
          <SearchResults
            isSearching={isSearching}
            searchMatches={searchMatches}
            searchQuery={searchQuery}
            sortedPages={sortedPages}
            matchesByPage={matchesByPage}
            pageStartIndices={pageStartIndices}
            currentMatchIndex={currentMatchIndex}
            onSelect={handleSelect}
          />
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
