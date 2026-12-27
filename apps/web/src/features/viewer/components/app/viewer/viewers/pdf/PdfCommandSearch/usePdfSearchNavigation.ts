import { useCallback, useState } from "react";

import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import type { PdfSearchMatch } from "@/features/viewer/hooks/pdf/usePdfSearch";

interface PdfSearchNavigationOptions {
  isOpen: boolean;
  onClose: () => void;
  searchMatches: PdfSearchMatch[];
  flattenedMatches: PdfSearchMatch[];
  externalCurrentMatchIndex?: number | undefined;
  onCurrentMatchIndexChange?: ((index: number) => void) | undefined;
  onNavigateToMatch: (
    match: PdfSearchMatch,
    options?: { intent?: "preview" | "select" | undefined },
  ) => void;
}

export function usePdfSearchNavigation({
  isOpen,
  onClose,
  searchMatches,
  flattenedMatches,
  externalCurrentMatchIndex,
  onCurrentMatchIndexChange,
  onNavigateToMatch,
}: PdfSearchNavigationOptions) {
  const [internalCurrentIndex, setInternalCurrentIndex] = useState(0);

  const [prevMatchCount, setPrevMatchCount] = useState(0);
  if (searchMatches.length !== prevMatchCount) {
    setPrevMatchCount(searchMatches.length);
    if (prevMatchCount === 0 && searchMatches.length > 0) {
      setInternalCurrentIndex(0);
    }
  }

  const currentMatchIndex =
    externalCurrentMatchIndex !== undefined
      ? externalCurrentMatchIndex
      : internalCurrentIndex;

  const setCurrentMatchIndex = useCallback(
    (index: number) => {
      if (onCurrentMatchIndexChange) {
        onCurrentMatchIndexChange(index);
      } else {
        setInternalCurrentIndex(index);
      }
    },
    [onCurrentMatchIndexChange],
  );

  const handleSelect = useCallback(
    (match: PdfSearchMatch, index: number) => {
      setCurrentMatchIndex(index);
      onNavigateToMatch(match, { intent: "select" });
    },
    [onNavigateToMatch, setCurrentMatchIndex],
  );

  const canNavigate = isOpen && flattenedMatches.length > 0;

  useKeyboardShortcut(
    "arrowdown",
    useCallback(
      (e) => {
        if (canNavigate) {
          e.preventDefault();
          const nextIndex = (currentMatchIndex + 1) % flattenedMatches.length;
          setCurrentMatchIndex(nextIndex);
          const nextMatch = flattenedMatches[nextIndex];
          if (nextMatch) {
            onNavigateToMatch(nextMatch, { intent: "preview" });
          }
        }
      },
      [
        canNavigate,
        currentMatchIndex,
        flattenedMatches,
        setCurrentMatchIndex,
        onNavigateToMatch,
      ],
    ),
  );

  useKeyboardShortcut(
    "arrowup",
    useCallback(
      (e) => {
        if (canNavigate) {
          e.preventDefault();
          const prevIndex =
            currentMatchIndex === 0
              ? flattenedMatches.length - 1
              : currentMatchIndex - 1;
          setCurrentMatchIndex(prevIndex);
          const prevMatch = flattenedMatches[prevIndex];
          if (prevMatch) {
            onNavigateToMatch(prevMatch, { intent: "preview" });
          }
        }
      },
      [
        canNavigate,
        currentMatchIndex,
        flattenedMatches,
        setCurrentMatchIndex,
        onNavigateToMatch,
      ],
    ),
  );

  useKeyboardShortcut(
    "enter",
    useCallback(
      (e) => {
        if (canNavigate && currentMatchIndex >= 0) {
          e.preventDefault();
          const match = flattenedMatches[currentMatchIndex];
          if (match) {
            onNavigateToMatch(match, { intent: "select" });
          }
        }
      },
      [canNavigate, currentMatchIndex, flattenedMatches, onNavigateToMatch],
    ),
  );

  useKeyboardShortcut("escape", () => {
    if (isOpen) {
      onClose();
    }
  });

  return { currentMatchIndex, setCurrentMatchIndex, handleSelect };
}
