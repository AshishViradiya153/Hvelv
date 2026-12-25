"use client";

import * as React from "react";

import { useDelimitedParse } from "../../hooks/useCsvParse";
import { cn } from "../../lib/utils";
import { CsvSearchPopover } from "../csvSearch";
import { CSV_MIN_COL_WIDTH, EMPTY_HEADERS, EMPTY_ROWS } from "./constants";
import { useCsvViewerGlide } from "./hooks/useCsvViewerGlide";
import { useCsvViewerGrid, useCsvViewerIsDark } from "./hooks/useCsvViewerGrid";
import { useCsvViewerLayout } from "./hooks/useCsvViewerLayout";
import { useCsvViewerRowHeights } from "./hooks/useCsvViewerRowHeights";
import { useCsvViewerRows } from "./hooks/useCsvViewerRows";
import { useCsvViewerSearchOpen } from "./hooks/useCsvViewerSearchOpen";
import { CsvViewerGridSkeleton } from "./ui/csvViewerSkeletons";
import { CsvViewerToolbar } from "./ui/csvViewerToolbar";

export function CsvViewerSurface({
  className,
  data,
  fileName,
  fileKey = "",
  onClose,
  onDownload,
  isDownloading = false,
  skeleton = true,
  onReady,
}: {
  className?: string | undefined;
  data: string;
  fileName?: string | undefined;
  fileKey?: string | undefined;
  onClose?: (() => void) | undefined;
  onDownload?: (() => void) | undefined;
  isDownloading?: boolean | undefined;
  skeleton?: boolean | undefined;
  onReady?: (() => void) | undefined;
}) {
  const isDark = useCsvViewerIsDark();
  const {
    parsed,
    isParsing,
    error: parseError,
  } = useDelimitedParse(data, fileName);
  const {
    glide,
    loadError,
    gridRef,
    gridSelection,
    resolveCellLink,
    onClearSel,
    onGoToMatch,
    onGridSelectionChange,
  } = useCsvViewerGlide();
  const { searchOpen, setSearchOpen } = useCsvViewerSearchOpen();

  const ready = !isParsing && Boolean(glide);
  const onReadyEvent = React.useEffectEvent(() => onReady?.());
  React.useLayoutEffect(() => {
    if (ready || parseError || loadError) onReadyEvent();
  }, [ready, parseError, loadError]);
  const headers = parsed?.headers ?? EMPTY_HEADERS;
  const rows = parsed?.rows ?? EMPTY_ROWS;
  const columnCount = headers.length;
  const parseErrorMessage = parseError ?? parsed?.error ?? null;

  const { sort, rowOrder, onHeaderClicked } = useCsvViewerRows(
    rows,
    onClearSel,
  );
  const {
    zoom,
    onZoomChange,
    columnWidths,
    baseRowHeight,
    onRowHeightChange,
    scale,
    layoutMetrics,
    getBaseColumnWidth,
    hasCustomWidths,
    onFitColumns,
    onResetColumns,
    onColumnResize,
  } = useCsvViewerLayout({ headers, rows, rowOrder });
  const { wrapText, onWrapTextChange, getRowHeight } = useCsvViewerRowHeights({
    zoom,
    baseRowHeight,
    columnWidths,
    headers,
    getBaseColumnWidth,
    layoutMetrics,
    rowOrder,
    rows,
    scale,
    sort,
  });
  const { theme, columns, getCellContent } = useCsvViewerGrid({
    getBaseColumnWidth,
    glide,
    headers,
    isDark,
    resolveCellLink,
    rowOrder,
    rows,
    scale,
    sort,
    wrapText,
  });

  const gridToolbarDisabled = rows.length === 0 || Boolean(parseErrorMessage);

  React.useLayoutEffect(() => {
    if (!glide || rows.length === 0 || columnCount === 0) return;

    const frame = window.requestAnimationFrame(() => {
      gridRef.current?.updateCells([{ cell: [0, 0] }]);
    });

    return () => window.cancelAnimationFrame(frame);
  }, [columnCount, rows.length, glide, wrapText, gridRef]);

  return (
    <div
      data-slot="csv-viewer"
      className={cn(
        "bg-background flex h-full min-h-0 w-full flex-col overflow-hidden",
        className,
      )}
    >
      <CsvViewerToolbar
        fileName={fileName}
        onClose={onClose}
        onDownload={onDownload}
        flags={{
          controlsDisabled: gridToolbarDisabled,
          hasCustomWidths,
          isDownloading,
          wrapText,
        }}
        search={
          <CsvSearchPopover
            rows={rows}
            order={rowOrder}
            fileKey={fileKey}
            open={searchOpen}
            onOpenChange={setSearchOpen}
            onGoToMatch={onGoToMatch}
            onClearSel={onClearSel}
            disabled={gridToolbarDisabled}
          />
        }
        zoom={zoom}
        onZoomChange={onZoomChange}
        rowHeight={baseRowHeight}
        onRowHeightChange={onRowHeightChange}
        onFitColumns={onFitColumns}
        onResetColumns={onResetColumns}
        onWrapTextChange={onWrapTextChange}
      />
      <div className="min-h-0 flex-1">
        {parseErrorMessage ? (
          <div className="text-destructive flex h-full items-center justify-center px-4 text-center text-sm">
            {parseErrorMessage}
          </div>
        ) : loadError ? (
          <div className="text-destructive flex h-full items-center justify-center px-4 text-center text-sm">
            The grid failed to load. {loadError}
          </div>
        ) : isParsing || !glide ? (
          skeleton ? (
            <CsvViewerGridSkeleton />
          ) : (
            <div className="h-full min-h-0" aria-busy />
          )
        ) : rows.length === 0 ? (
          <div className="text-muted-foreground flex h-full items-center justify-center px-4 text-center text-sm">
            This file has no rows to display.
          </div>
        ) : (
          <glide.DataEditor
            ref={gridRef}
            columns={columns}
            rows={rows.length}
            getCellContent={getCellContent}
            onColumnResize={onColumnResize}
            onHeaderClicked={onHeaderClicked}
            minColumnWidth={scale(CSV_MIN_COL_WIDTH)}
            rowMarkers="number"
            rowSelectionMode="multi"
            gridSelection={gridSelection ?? glide.emptyGridSelection}
            onGridSelectionChange={onGridSelectionChange}
            onCellActivated={() => undefined}
            keybindings={{ search: false }}
            smoothScrollX
            smoothScrollY
            getCellsForSelection
            width="100%"
            height="100%"
            theme={theme}
            rowHeight={getRowHeight}
            headerHeight={scale(36)}
          />
        )}
      </div>
    </div>
  );
}
