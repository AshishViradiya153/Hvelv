import { useCallback, type ReactNode } from "react";
import { plural } from "@lingui/core/macro";
import { Plural, Trans, useLingui } from "@lingui/react/macro";

import {
  CommandEmpty,
  CommandGroup,
  CommandItem,
} from "@hvelv/ui/components/command";
import { Spinner } from "@hvelv/ui/components/spinner";
import { cn } from "@hvelv/ui/lib/utils";

import type { PdfSearchMatch } from "@/features/viewer/hooks/pdf/usePdfSearch";
import { MIN_QUERY_LENGTH } from "@/lib/pdf/searchTypes";

interface SearchResultsProps {
  isSearching: boolean;
  searchMatches: PdfSearchMatch[];
  searchQuery: string;
  sortedPages: number[];
  matchesByPage: Map<number, PdfSearchMatch[]>;
  pageStartIndices: Map<number, number>;
  currentMatchIndex: number;
  onSelect: (match: PdfSearchMatch, index: number) => void;
}

export function SearchResults({
  isSearching,
  searchMatches,
  searchQuery,
  sortedPages,
  matchesByPage,
  pageStartIndices,
  currentMatchIndex,
  onSelect,
}: SearchResultsProps) {
  const { t } = useLingui();
  const highlightText = useCallback(
    (text: string, query: string): ReactNode => {
      const term = query.trim();
      if (!term || !text) return text;
      const safeQuery = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const parts = text.split(new RegExp(`(${safeQuery})`, "gi"));
      const seen = new Map<string, number>();
      return (
        <>
          {parts.map((part) => {
            const occurrence = seen.get(part) ?? 0;
            seen.set(part, occurrence + 1);
            const partKey = `${part}:${occurrence}`;
            return part.toLowerCase() === query.toLowerCase() ? (
              <mark
                key={partKey}
                className="bg-warning rounded px-0.5 font-medium"
              >
                {part}
              </mark>
            ) : (
              <span key={partKey}>{part}</span>
            );
          })}
        </>
      );
    },
    [],
  );

  const hasResults = searchMatches.length > 0;
  const hasQuery = searchQuery.trim().length >= MIN_QUERY_LENGTH;
  const showResults = hasQuery && hasResults && !isSearching;
  const currentMatchNumber = currentMatchIndex + 1;
  const totalMatches = searchMatches.length;
  const sortedPageCount = sortedPages.length;
  const resultsSummary =
    sortedPageCount > 1
      ? t`${currentMatchNumber} of ${totalMatches} ${plural(totalMatches, {
          one: "result",
          other: "results",
        })} across ${sortedPageCount} pages`
      : t`${currentMatchNumber} of ${totalMatches} ${plural(totalMatches, {
          one: "result",
          other: "results",
        })}`;

  if (isSearching) {
    return (
      <div className="bg-muted/50 border-border/60 flex flex-col items-center justify-center gap-3 rounded-lg border py-10">
        <Spinner className="text-primary h-8 w-8" aria-hidden />
        <div className="flex flex-col items-center gap-0.5">
          <span className="text-foreground text-sm font-medium">
            <Trans>Searching document…</Trans>
          </span>
          <span className="text-muted-foreground text-xs">
            <Trans>Matching text across pages</Trans>
          </span>
        </div>
      </div>
    );
  }

  if (showResults) {
    return (
      <>
        <div className="bg-muted -mt-px flex items-center justify-between rounded-t-none border-b px-3 py-2">
          <span className="text-muted-foreground text-xs font-medium">
            {resultsSummary}
          </span>
        </div>

        {sortedPages.map((pageNumber) => {
          const pageMatches = matchesByPage.get(pageNumber) || [];
          if (pageMatches.length === 0) return null;
          const matchCount = pageMatches.length;
          const pageStartIndex = pageStartIndices.get(pageNumber) ?? 0;

          return (
            <CommandGroup
              key={pageNumber}
              heading={
                <div className="flex w-full items-center justify-between">
                  <span className="text-foreground text-xs font-semibold">
                    <Trans>Page {pageNumber}</Trans>
                  </span>
                  <span className="text-muted-foreground text-xs font-medium">
                    <Plural
                      value={matchCount}
                      one="# match"
                      other="# matches"
                    />
                  </span>
                </div>
              }
            >
              {pageMatches.map((match, pageIndex) => {
                const globalIndex = pageStartIndex + pageIndex;
                const isCurrentMatch = globalIndex === currentMatchIndex;
                const fullLineText = match.fullLine || match.text || "";
                const headingText = match.heading;

                return (
                  <CommandItem
                    key={`${pageNumber}-${pageIndex}`}
                    value={`page-${pageNumber}-match-${pageIndex}-${fullLineText.substring(0, 20)}`}
                    onSelect={() => onSelect(match, globalIndex)}
                    className={cn(
                      "mb-0.5 cursor-pointer",
                      isCurrentMatch && "bg-accent",
                    )}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      {headingText && (
                        <div className="text-muted-foreground line-clamp-1 flex items-center gap-1 truncate text-xs font-semibold">
                          {isCurrentMatch && (
                            <div className="bg-primary h-1.5 w-1.5 shrink-0 rounded-full" />
                          )}
                          {headingText}
                        </div>
                      )}
                      <div className="text-foreground mt-1 line-clamp-2 text-sm">
                        {highlightText(fullLineText, searchQuery)}
                      </div>
                    </div>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          );
        })}
      </>
    );
  }

  if (hasQuery && !hasResults) {
    return (
      <CommandEmpty>
        <div className="py-6 text-center">
          <div className="text-muted-foreground text-sm">
            <Trans>
              No results found for{" "}
              <span className="font-medium">“{searchQuery}”</span>
            </Trans>
          </div>
        </div>
      </CommandEmpty>
    );
  }

  if (searchQuery.length > 0 && searchQuery.length < MIN_QUERY_LENGTH) {
    return (
      <CommandEmpty>
        <div className="py-6 text-center">
          <div className="text-muted-foreground text-sm">
            <Trans>Type at least {MIN_QUERY_LENGTH} characters to search</Trans>
          </div>
        </div>
      </CommandEmpty>
    );
  }

  return (
    <CommandEmpty>
      <div className="py-6 text-center">
        <div className="text-muted-foreground text-sm">
          <Trans>Start typing to search in the document</Trans>
        </div>
      </div>
    </CommandEmpty>
  );
}
