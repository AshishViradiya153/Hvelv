"use client";

import * as React from "react";

import { cellA1 } from "./cellA1";
import { SheetSearchPopover } from "./sheetSearch";

const ROW_BATCH = 500;

const lowercasedRowsCache = new WeakMap<readonly string[][], string[][]>();

export type CsvMatch = {
  col: number;
  row: number;
};

async function findMatches(
  rows: string[][],
  order: readonly number[],
  rawQuery: string,
): Promise<CsvMatch[]> {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return [];

  // The cache is keyed on the source rows (not the order), so re-sorting or
  // stepping through matches never forces a full re-lowercase of the dataset.
  let lowerRows = lowercasedRowsCache.get(rows);
  if (!lowerRows) {
    lowerRows = rows.map((cells) => cells.map((cell) => cell.toLowerCase()));
    lowercasedRowsCache.set(rows, lowerRows);
  }

  const matches: CsvMatch[] = [];
  const rowCount = rows.length;

  for (let start = 0; start < rowCount; start += ROW_BATCH) {
    const end = Math.min(start + ROW_BATCH, rowCount);

    // Grid row `i` maps to source row `order[i]`; matches carry the grid-row
    // index so the viewer scrolls to the correct (sorted) position.
    for (let i = start; i < end; i += 1) {
      const srcRow = order[i];
      if (srcRow === undefined) continue;
      const cells = lowerRows[srcRow] ?? [];

      for (let col = 0; col < cells.length; col += 1) {
        const text = cells[col] ?? "";
        if (!text.includes(query)) continue;

        matches.push({ col, row: i });
      }
    }

    await new Promise<void>((resolve) => {
      window.setTimeout(resolve, 0);
    });
  }

  return matches;
}

export function CsvSearchPopover({
  rows,
  order,
  fileKey,
  open,
  onOpenChange,
  onGoToMatch,
  onClearSel,
  disabled = false,
}: {
  rows: string[][];
  order: readonly number[];
  fileKey: string;
  open?: boolean | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
  onGoToMatch: (match: CsvMatch) => void;
  onClearSel: () => void;
  disabled?: boolean | undefined;
}) {
  const [draft, setDraft] = React.useState("");
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<CsvMatch[]>([]);
  const [matchIndex, setMatchIndex] = React.useState(0);
  const [isSearching, setIsSearching] = React.useState(false);
  const reqIdRef = React.useRef(0);
  const appliedKeyRef = React.useRef("");
  const onGoToMatchRef = React.useRef(onGoToMatch);
  const onClearSelRef = React.useRef(onClearSel);

  React.useEffect(() => {
    onGoToMatchRef.current = onGoToMatch;
    onClearSelRef.current = onClearSel;
  });

  const active = results[matchIndex] ?? null;

  const reset = React.useCallback(() => {
    reqIdRef.current += 1;
    setDraft("");
    setQuery("");
    setResults([]);
    setMatchIndex(0);
    setIsSearching(false);
    appliedKeyRef.current = "";
  }, []);

  const focusMatch = React.useCallback((match: CsvMatch, index: number) => {
    const key = `${match.row}:${match.col}`;
    if (appliedKeyRef.current === key) return;

    appliedKeyRef.current = key;
    setMatchIndex(index);
    onGoToMatchRef.current(match);
  }, []);

  const runSearch = React.useCallback(() => {
    const nextQuery = draft.trim();
    const reqId = reqIdRef.current + 1;
    reqIdRef.current = reqId;
    appliedKeyRef.current = "";
    setQuery(nextQuery);
    setMatchIndex(0);

    if (!nextQuery) {
      reset();
      onClearSelRef.current();
      return;
    }

    setIsSearching(true);
    void findMatches(rows, order, nextQuery)
      .then((nextResults) => {
        if (reqIdRef.current !== reqId) return;

        setResults(nextResults);
        if (nextResults[0]) {
          focusMatch(nextResults[0], 0);
        } else {
          onClearSelRef.current();
        }
      })
      .catch(() => {
        if (reqIdRef.current !== reqId) return;
        setResults([]);
        onClearSelRef.current();
      })
      .finally(() => {
        if (reqIdRef.current !== reqId) return;
        setIsSearching(false);
      });
  }, [draft, focusMatch, order, reset, rows]);

  const clear = React.useCallback(() => {
    reset();
    onClearSelRef.current();
  }, [reset]);

  const stepMatch = React.useCallback(
    (dir: 1 | -1) => {
      if (!results.length) return;

      const next = (matchIndex + dir + results.length) % results.length;
      const match = results[next];
      if (!match) return;

      focusMatch(match, next);
    },
    [focusMatch, matchIndex, results],
  );

  const goToIndex = React.useCallback(
    (index: number) => {
      if (!results.length) return;

      const i = Math.min(results.length - 1, Math.max(0, index));
      const match = results[i];
      if (!match) return;

      appliedKeyRef.current = "";
      focusMatch(match, i);
    },
    [focusMatch, results],
  );

  const [prevFileKey, setPrevFileKey] = React.useState(fileKey);
  if (prevFileKey !== fileKey) {
    setPrevFileKey(fileKey);
    setDraft("");
    setQuery("");
    setResults([]);
    setMatchIndex(0);
    setIsSearching(false);
  }

  React.useEffect(() => {
    reqIdRef.current += 1;
    appliedKeyRef.current = "";
  }, [fileKey]);

  return (
    <SheetSearchPopover
      open={open}
      onOpenChange={onOpenChange}
      disabled={disabled}
      placeholder="Search CSV"
      triggerLabel="Search CSV"
      draft={draft}
      onDraftChange={setDraft}
      query={query}
      isSearching={isSearching}
      total={results.length}
      matchIndex={matchIndex}
      matchLabel={active ? cellA1(active.col, active.row) : undefined}
      onSearch={runSearch}
      onClear={clear}
      onNext={() => stepMatch(1)}
      onPrev={() => stepMatch(-1)}
      onGoToIndex={goToIndex}
      pinOpen
    />
  );
}
