import { useMemo } from "react";

import type { PdfSearchMatch } from "@/features/viewer/hooks/pdf/usePdfSearch";

export function usePdfSearchMatchGroups(searchMatches: PdfSearchMatch[]) {
  const { matchesByPage, sortedPages, pageStartIndices } = useMemo(() => {
    const grouped = new Map<number, PdfSearchMatch[]>();
    searchMatches.forEach((match) => {
      const page = match.pageNumber;
      let existing = grouped.get(page);
      if (!existing) {
        existing = [];
        grouped.set(page, existing);
      }
      existing.push(match);
    });

    const sorted = Array.from(grouped.keys()).sort((a, b) => a - b);

    const startIndices = new Map<number, number>();
    let currentIndex = 0;
    for (const pageNumber of sorted) {
      startIndices.set(pageNumber, currentIndex);
      currentIndex += (grouped.get(pageNumber) || []).length;
    }

    return {
      matchesByPage: grouped,
      sortedPages: sorted,
      pageStartIndices: startIndices,
    };
  }, [searchMatches]);

  const flattenedMatches = useMemo(() => {
    return sortedPages.flatMap((pageNumber) => {
      return matchesByPage.get(pageNumber) || [];
    });
  }, [sortedPages, matchesByPage]);

  return { matchesByPage, sortedPages, pageStartIndices, flattenedMatches };
}
