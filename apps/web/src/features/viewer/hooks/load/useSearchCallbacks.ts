"use client";

import { useCallback, useRef } from "react";
import { useDebouncedCallback } from "use-debounce";

import { MIN_QUERY_LENGTH } from "@/lib/pdf/searchTypes";

import {
  findPdfSearchMatchIndex,
  type PdfSearchMatch,
} from "../pdf/usePdfSearch";

const SEARCH_DEBOUNCE_MS = 220;

export interface ViewerCallbacksOptions {
  setSearchQuery: (query: string) => void;
  performSearch: (query: string) => void;
  setCurrentMatchIndex: (index: number) => void;
  setIsCommandSearchOpen?: ((open: boolean) => void) | undefined;
  setPendingCommandClose?:
    | ((
        value: {
          pageNumber: number;
          matchIndex: number;
        } | null,
      ) => void)
    | undefined;
  searchMatches?: PdfSearchMatch[] | undefined;
}

export function useSearchCallbacks({
  setSearchQuery,
  performSearch,
  setCurrentMatchIndex,
  setIsCommandSearchOpen,
  setPendingCommandClose,
  searchMatches,
}: ViewerCallbacksOptions) {
  const debounceGenerationRef = useRef(0);

  const debouncedPerformSearch = useDebouncedCallback(
    (q: string, g: number) => {
      if (debounceGenerationRef.current !== g) return;
      performSearch(q);
    },
    SEARCH_DEBOUNCE_MS,
  );

  const handleSearchClose = useCallback(() => {
    debounceGenerationRef.current += 1;
    setSearchQuery("");
    performSearch("");
    setCurrentMatchIndex(0);
  }, [setSearchQuery, performSearch, setCurrentMatchIndex]);

  const handleSearchQueryChange = useCallback(
    (query: string) => {
      setSearchQuery(query);
      const trimmed = query.trim();

      if (trimmed.length >= MIN_QUERY_LENGTH) {
        const generation = debounceGenerationRef.current;
        debouncedPerformSearch(query, generation);
      } else {
        debounceGenerationRef.current += 1;
        performSearch("");
        setCurrentMatchIndex(0);
      }
    },
    [
      setSearchQuery,
      performSearch,
      setCurrentMatchIndex,
      debouncedPerformSearch,
    ],
  );

  const handleCommandSearchClose = useCallback(() => {
    setIsCommandSearchOpen?.(false);
    setPendingCommandClose?.(null);
  }, [setIsCommandSearchOpen, setPendingCommandClose]);

  const createNavigateToMatch = useCallback(
    (navigate: (match: PdfSearchMatch) => void) =>
      (
        match: PdfSearchMatch,
        options?: { intent?: "preview" | "select" | undefined },
      ) => {
        if (!searchMatches || !setPendingCommandClose) return;
        const matchIndex = findPdfSearchMatchIndex(searchMatches, match);
        if (matchIndex >= 0) {
          setCurrentMatchIndex(matchIndex);
        }
        if (options?.intent === "select" && matchIndex >= 0) {
          setPendingCommandClose({
            pageNumber: match.pageNumber,
            matchIndex,
          });
        }
        navigate(match);
      },
    [searchMatches, setCurrentMatchIndex, setPendingCommandClose],
  );

  return {
    handleSearchClose,
    handleSearchQueryChange,
    handleCommandSearchClose:
      setIsCommandSearchOpen && setPendingCommandClose
        ? handleCommandSearchClose
        : undefined,
    createNavigateToMatch:
      searchMatches && setPendingCommandClose
        ? createNavigateToMatch
        : undefined,
  };
}
