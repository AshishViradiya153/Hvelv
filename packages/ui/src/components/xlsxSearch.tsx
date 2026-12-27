"use client";

import * as React from "react";
import {
  useXlsxViewer,
  type XlsxCellAddress,
  type XlsxSheetData,
  type XlsxViewerController,
} from "@extend-ai/react-xlsx";

import { cellA1 } from "./cellA1";
import { SheetSearchPopover } from "./sheetSearch";

const ROW_BATCH = 500;
const GRID_HEADER_H = 24;
const GRID_ROW_HEADER_W = 40;
const SEARCH_BATCH_CONCURRENCY = 6;
const MAX_SEARCH_RESULTS = 1000;

type XlsxMatch = {
  cell: XlsxCellAddress;
  displayValue: string;
  formula?: string | undefined;
  sheetIndex: number;
  sheetName: string;
  sheetId: number;
};

type BatchCell = {
  col?: unknown;
  formula?: unknown;
  value?: unknown;
};

type BatchRow = {
  cells?: unknown;
  index?: unknown;
};

function normText(value: unknown) {
  if (typeof value === "string") return value;
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString();
  if (
    typeof value === "number" ||
    typeof value === "boolean" ||
    typeof value === "bigint"
  ) {
    return String(value);
  }
  try {
    const json = JSON.stringify(value);
    return typeof json === "string" ? json : "";
  } catch {
    return "";
  }
}

function cellText(value: unknown) {
  if (!value || typeof value !== "object") return normText(value);

  const v = value as {
    asBoolean?: (() => boolean | null) | undefined;
    asError?: (() => string | null) | undefined;
    asNumber?: (() => number | null) | undefined;
    asText?: (() => string | null) | undefined;
    is_boolean?: boolean | undefined;
    is_empty?: boolean | undefined;
    is_error?: boolean | undefined;
    is_number?: boolean | undefined;
    is_text?: boolean | undefined;
  };

  if (v.is_empty) return "";
  if (v.is_error) return v.asError?.() ?? "";
  if (v.is_text) return v.asText?.() ?? "";
  if (v.is_number) return normText(v.asNumber?.());
  if (v.is_boolean) return v.asBoolean?.() ? "TRUE" : "FALSE";

  return normText(value);
}

function readCellText(
  controller: XlsxViewerController,
  sheet: XlsxSheetData,
  row: number,
  col: number,
) {
  const ws = controller.workbook?.getSheet(sheet.workbookSheetIndex);
  if (!ws) return { displayValue: "", formula: "" };

  const formula = ws.getFormulaAt(row, col) ?? "";
  const cached = formula
    ? sheet.cachedFormulaValues[cellA1(col, row)]
    : undefined;
  const formatted = ws.getFormattedValueAt(row, col);

  if (
    formatted &&
    !(formula && cached !== undefined && formatted.startsWith("#"))
  ) {
    return { displayValue: formatted, formula };
  }

  const calc = ws.getCalculatedValueAt(row, col);
  const displayValue =
    formula && cached !== undefined && calc.is_error ? cached : cellText(calc);

  return { displayValue, formula };
}

function batchRows(rows: unknown): BatchRow[] {
  return Array.isArray(rows)
    ? rows.filter(
        (row): row is BatchRow => typeof row === "object" && row !== null,
      )
    : [];
}

function batchCells(row: BatchRow): BatchCell[] {
  return Array.isArray(row.cells)
    ? row.cells.filter(
        (cell): cell is BatchCell => typeof cell === "object" && cell !== null,
      )
    : [];
}

function matchesQuery(text: string, formula: string, query: string) {
  return (
    text.toLowerCase().includes(query) || formula.toLowerCase().includes(query)
  );
}

async function findMatches(
  controller: XlsxViewerController,
  rawQuery: string,
): Promise<{ matches: XlsxMatch[]; truncated: boolean }> {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return { matches: [], truncated: false };

  const results: XlsxMatch[] = [];
  let truncated = false;
  const stopState = { stopped: false };
  const isStopped = (): boolean => stopState.stopped;

  const pushMatch = (
    row: number,
    col: number,
    displayValue: string,
    formula: string,
    sheetIndex: number,
    sheet: XlsxSheetData,
  ) => {
    if (results.length >= MAX_SEARCH_RESULTS) {
      truncated = true;
      stopState.stopped = true;
      return;
    }

    results.push({
      cell: { row, col },
      displayValue,
      formula,
      sheetIndex,
      sheetName: sheet.name,
      sheetId: sheet.workbookSheetIndex,
    });
  };

  for (const [sheetIndex, sheet] of controller.sheets.entries()) {
    if (isStopped()) break;

    const startRow = Math.max(0, sheet.minUsedRow);
    const endRow = Math.max(startRow, sheet.maxUsedRow);
    const cols = sheet.visibleCols.filter(
      (col) => col >= sheet.minUsedCol && col <= sheet.maxUsedCol,
    );
    const rowSet = new Set(sheet.visibleRows);
    const colSet = new Set(cols);

    if (!cols.length || sheet.maxUsedRow < sheet.minUsedRow) continue;

    const ws = controller.workbook?.getSheet(sheet.workbookSheetIndex);
    const wsBatch = ws as
      | {
          getRowsBatch?:
            | ((
                startRow: number,
                rowCount: number,
                options?: Record<string, unknown>,
              ) => unknown)
            | undefined;
        }
      | undefined;

    const batchStarts: number[] = [];
    for (
      let batchStart = startRow;
      batchStart <= endRow;
      batchStart += ROW_BATCH
    ) {
      batchStarts.push(batchStart);
    }

    const batchRowsList = await mapWithConcurrency(
      batchStarts,
      SEARCH_BATCH_CONCURRENCY,
      async (batchStart) => {
        if (isStopped()) return null;

        const rowCount = Math.min(ROW_BATCH, endRow - batchStart + 1);
        const rows = controller.getRowsBatchAsync
          ? await controller.getRowsBatchAsync(
              sheet.workbookSheetIndex,
              batchStart,
              rowCount,
            )
          : wsBatch?.getRowsBatch?.(batchStart, rowCount, {
              includeFormulas: true,
              useFormattedValues: true,
            });
        return { batchStart, rowCount, rows };
      },
    );

    for (const batch of batchRowsList) {
      if (!batch || isStopped()) break;

      const { batchStart, rowCount, rows } = batch;

      if (rows) {
        for (const rowEntry of batchRows(rows)) {
          const row = Number(rowEntry.index);
          if (!Number.isInteger(row) || !rowSet.has(row)) continue;

          for (const cell of batchCells(rowEntry)) {
            const col = Number(cell.col);
            if (!Number.isInteger(col) || !colSet.has(col)) continue;

            const displayValue = normText(cell.value);
            const formula = normText(cell.formula);

            if (!matchesQuery(displayValue, formula, query)) continue;

            pushMatch(row, col, displayValue, formula, sheetIndex, sheet);
          }
        }
        continue;
      }

      if (!ws) continue;

      const batchEnd = batchStart + rowCount - 1;
      for (const row of sheet.visibleRows) {
        if (row < batchStart || row > batchEnd) continue;

        for (const col of cols) {
          const { displayValue, formula } = readCellText(
            controller,
            sheet,
            row,
            col,
          );
          if (!matchesQuery(displayValue, formula, query)) continue;

          pushMatch(row, col, displayValue, formula, sheetIndex, sheet);
        }
      }
    }
  }

  return { matches: results, truncated };
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  const worker = async () => {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await fn(items[index] as T, index);
    }
  };

  const workers = Array.from({ length: Math.min(limit, items.length) }, () =>
    worker(),
  );
  await Promise.all(workers);
  return results;
}

const sheetSumsCache = new WeakMap<
  XlsxSheetData,
  { rowCum: number[]; colCum: number[] }
>();

function getSheetSums(sheet: XlsxSheetData) {
  const cached = sheetSumsCache.get(sheet);
  if (cached) return cached;

  const { rowHeights, colWidths } = sheet;
  const rowCum = new Array<number>(rowHeights.length + 1);
  const colCum = new Array<number>(colWidths.length + 1);
  rowCum[0] = 0;
  colCum[0] = 0;
  for (let i = 0; i < rowHeights.length; i += 1) {
    rowCum[i + 1] = (rowCum[i] ?? 0) + (rowHeights[i] ?? 0);
  }
  for (let i = 0; i < colWidths.length; i += 1) {
    colCum[i + 1] = (colCum[i] ?? 0) + (colWidths[i] ?? 0);
  }

  const sums = { rowCum, colCum };
  sheetSumsCache.set(sheet, sums);
  return sums;
}

function scrollToMatch({
  controller,
  match,
  viewport,
}: {
  controller: XlsxViewerController;
  match: XlsxMatch;
  viewport: HTMLDivElement | null;
}) {
  if (!viewport) return;

  const sheet = controller.sheets[match.sheetIndex];
  if (!sheet) return;

  const rowI = sheet.visibleRows.indexOf(match.cell.row);
  const colI = sheet.visibleCols.indexOf(match.cell.col);
  if (rowI < 0 || colI < 0) return;

  const zoom = Math.max(0.1, controller.zoomScale / 100);
  const headerH = GRID_HEADER_H * zoom;
  const rowHeaderW = GRID_ROW_HEADER_W * zoom;
  const { rowCum, colCum } = getSheetSums(sheet);
  const rowStart = headerH + (rowCum[rowI] ?? 0) * zoom;
  const colStart = rowHeaderW + (colCum[colI] ?? 0) * zoom;
  const rowEnd =
    rowStart + (sheet.rowHeights[rowI] ?? sheet.defaultRowHeightPx) * zoom;
  const colEnd =
    colStart + (sheet.colWidths[colI] ?? sheet.defaultColWidthPx) * zoom;
  let top = viewport.scrollTop;
  let left = viewport.scrollLeft;
  const viewTop = viewport.scrollTop + headerH;
  const viewLeft = viewport.scrollLeft + rowHeaderW;
  const viewBottom = viewport.scrollTop + viewport.clientHeight;
  const viewRight = viewport.scrollLeft + viewport.clientWidth;

  if (rowStart < viewTop) {
    top = rowStart - headerH;
  } else if (rowEnd > viewBottom) {
    top = rowEnd - viewport.clientHeight;
  }

  if (colStart < viewLeft) {
    left = colStart - rowHeaderW;
  } else if (colEnd > viewRight) {
    left = colEnd - viewport.clientWidth;
  }

  viewport.scrollTo({
    left: Math.max(0, left),
    top: Math.max(0, top),
    behavior: "auto",
  });
}

export function XlsxSearchPopover({
  viewportRef,
  fileKey,
  open,
  onOpenChange,
}: {
  viewportRef: React.RefObject<HTMLDivElement | null>;
  fileKey: string;
  open?: boolean | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
}) {
  return (
    <XlsxSearchPopoverContent
      key={fileKey}
      viewportRef={viewportRef}
      open={open}
      onOpenChange={onOpenChange}
    />
  );
}

function XlsxSearchPopoverContent({
  viewportRef,
  open,
  onOpenChange,
}: {
  viewportRef: React.RefObject<HTMLDivElement | null>;
  open?: boolean | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
}) {
  const controller = useXlsxViewer();
  const [draft, setDraft] = React.useState("");
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<XlsxMatch[]>([]);
  const [truncated, setTruncated] = React.useState(false);
  const [matchIndex, setMatchIndex] = React.useState(0);
  const [isSearching, setIsSearching] = React.useState(false);
  const reqIdRef = React.useRef(0);
  const appliedKeyRef = React.useRef("");
  const pendingRef = React.useRef<XlsxMatch | null>(null);
  const active = results[matchIndex] ?? null;
  const disabled =
    controller.isLoading ||
    Boolean(controller.error) ||
    !controller.sheets.length;

  const focusMatch = React.useCallback(
    (match: XlsxMatch, index: number) => {
      const key = `${match.sheetId}:${match.cell.row}:${match.cell.col}`;
      setMatchIndex(index);

      if (appliedKeyRef.current === key) return;

      if (controller.activeSheetIndex !== match.sheetIndex) {
        pendingRef.current = match;
        appliedKeyRef.current = "";
        controller.setActiveSheetIndex(match.sheetIndex);
        return;
      }

      pendingRef.current = null;
      appliedKeyRef.current = key;
      controller.selectCell(match.cell);

      window.requestAnimationFrame(() => {
        scrollToMatch({
          controller,
          match,
          viewport: viewportRef.current,
        });
      });
    },
    [controller, viewportRef],
  );

  const runSearch = React.useCallback(() => {
    const nextQuery = draft.trim();
    const reqId = reqIdRef.current + 1;
    reqIdRef.current = reqId;
    appliedKeyRef.current = "";
    pendingRef.current = null;
    setQuery(nextQuery);
    setMatchIndex(0);

    if (!nextQuery) {
      setResults([]);
      setTruncated(false);
      setIsSearching(false);
      controller.clearSelection();
      return;
    }

    setIsSearching(true);
    void findMatches(controller, nextQuery)
      .then(({ matches, truncated: isTruncated }) => {
        if (reqIdRef.current !== reqId) return;
        setResults(matches);
        setTruncated(isTruncated);
        if (matches[0]) {
          focusMatch(matches[0], 0);
        } else {
          controller.clearSelection();
        }
      })
      .catch(() => {
        if (reqIdRef.current !== reqId) return;
        setResults([]);
        setTruncated(false);
        controller.clearSelection();
      })
      .finally(() => {
        if (reqIdRef.current !== reqId) return;
        setIsSearching(false);
      });
  }, [controller, draft, focusMatch]);

  const clear = React.useCallback(() => {
    reqIdRef.current += 1;
    setDraft("");
    setQuery("");
    setResults([]);
    setTruncated(false);
    setMatchIndex(0);
    setIsSearching(false);
    appliedKeyRef.current = "";
    pendingRef.current = null;
    controller.clearSelection();
  }, [controller]);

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
      pendingRef.current = null;
      focusMatch(match, i);
    },
    [focusMatch, results],
  );

  React.useEffect(() => {
    const pending = pendingRef.current;
    if (!pending) return;
    if (controller.activeSheetIndex !== pending.sheetIndex) return;

    pendingRef.current = null;
    appliedKeyRef.current = `${pending.sheetId}:${pending.cell.row}:${pending.cell.col}`;
    controller.selectCell(pending.cell);

    const frame = window.requestAnimationFrame(() => {
      scrollToMatch({
        controller,
        match: pending,
        viewport: viewportRef.current,
      });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [controller, controller.activeSheetIndex, viewportRef]);

  return (
    <SheetSearchPopover
      open={open}
      onOpenChange={onOpenChange}
      disabled={disabled}
      placeholder="Search workbook"
      triggerLabel="Search workbook"
      triggerClassName="pointer-events-auto"
      draft={draft}
      onDraftChange={setDraft}
      query={query}
      isSearching={isSearching}
      total={results.length}
      matchIndex={matchIndex}
      truncated={truncated}
      matchLabel={
        active
          ? `${active.sheetName}!${cellA1(active.cell.col, active.cell.row)}`
          : undefined
      }
      onSearch={runSearch}
      onClear={clear}
      onNext={() => stepMatch(1)}
      onPrev={() => stepMatch(-1)}
      onGoToIndex={goToIndex}
      pinOpen
    />
  );
}
