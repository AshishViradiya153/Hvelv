"use client";

import * as React from "react";
import type {
  GridCell,
  GridColumn,
  Item,
  Theme,
} from "@glideapps/glide-data-grid";

import "@glideapps/glide-data-grid/dist/index.css";

import { useTheme } from "next-themes";

import { effectiveCsvBool, toCsvBoolCell } from "@hvelv/shared/lib/csvBool";

import { useElementSize } from "../hooks/useElementSize";
import { useGlideDataGrid } from "../hooks/useGlideDataGrid";
import {
  ACTIONS_CELL_KIND,
  ACTIONS_COL,
  ACTIONS_COL_W,
  actionsRenderer,
} from "../lib/actionsRenderer";
import {
  gridTheme,
  severityTheme,
  type CellSeverity,
} from "../lib/glideGridTheme";
import { ActionsLayer, type RowActions } from "../lib/gridActionsCell";
import {
  BOOL_CELL_KIND,
  boolRenderer,
  type BoolCellState,
} from "../lib/gridBoolCell";
import { TextEditLayer } from "../lib/gridTextEditOverlay";
import { cn } from "../lib/utils";
import { Skeleton } from "./skeleton";

const DEFAULT_ROW_HEIGHT = 34;
const DEFAULT_HEADER_HEIGHT = 36;
const DEFAULT_TEXT_WIDTH = 160;
const DEFAULT_BOOL_WIDTH = 108;
const STATUS_COLUMN_WIDTH = 148;
const MIN_COLUMN_WIDTH = 72;
const MIN_GRID_HEIGHT = 320;

export type GridColKind = "text" | "boolean";

export interface GridCol {
  id: string;
  title: string;
  kind: GridColKind;
  width?: number | undefined;
}

const EMPTY_COLUMNS: GridCol[] = [];

export type { CellSeverity } from "../lib/glideGridTheme";

export interface EditableDataGridProps {
  readonly className?: string | undefined;
  readonly columns: GridCol[];
  readonly rowCount: number;
  readonly getCellValue: (row: number, colId: string) => string;
  readonly onCellChange: (row: number, colId: string, value: string) => void;
  readonly getCellSeverity?:
    ((row: number, colId: string) => CellSeverity | undefined) | undefined;
  readonly getCellHint?:
    ((row: number, colId: string) => string | undefined) | undefined;
  readonly getBooleanDefault?:
    ((row: number, colId: string) => boolean) | undefined;
  readonly isCellDisabled?:
    ((row: number, colId: string) => boolean) | undefined;
  readonly isCellInherited?:
    ((row: number, colId: string) => boolean) | undefined;
  readonly statusLabel?: ((row: number) => string) | undefined;
  readonly statusTone?: ((row: number) => CellSeverity | undefined) | undefined;
  readonly rowActions?: RowActions | undefined;
  readonly emptyMessage?: string | undefined;
  readonly fitContent?: boolean | undefined;
  readonly structKey?: string | undefined;
  readonly rowInvalidation?: { gen: number; rows: number[] } | undefined;
  readonly footer?: React.ReactNode | undefined;
}

const GRID_FOOTER_HEIGHT = 41;
const GRID_BORDER_INSET = 2;

function bodyHeight({
  fitContent,
  rowCount,
  maxHeight,
  footerReserve,
  headerHeight,
  rowHeight,
  minGridHeight,
}: {
  fitContent: boolean;
  rowCount: number;
  maxHeight: number;
  footerReserve: number;
  headerHeight: number;
  rowHeight: number;
  minGridHeight: number;
}): number {
  const contentHeight = headerHeight + rowCount * rowHeight + GRID_BORDER_INSET;
  const available =
    maxHeight > 0 ? Math.max(0, maxHeight - footerReserve) : contentHeight;

  if (fitContent) {
    return Math.min(contentHeight, available);
  }

  return maxHeight > 0 ? available : minGridHeight;
}

function paintRow(ref: React.RefObject<(row: number) => void>, row: number) {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => ref.current(row));
  });
}

function colWidth(column: GridCol) {
  if (column.kind === "boolean") return column.width ?? DEFAULT_BOOL_WIDTH;
  if (column.id === "name") return column.width ?? 200;
  return column.width ?? DEFAULT_TEXT_WIDTH;
}

function GridSkeleton({
  columnCount,
  rowCount = 8,
}: {
  columnCount: number;
  rowCount?: number | undefined;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-px overflow-hidden p-3">
      <div className="flex gap-px">
        <Skeleton className="h-8 w-10 shrink-0 rounded-sm" />
        {Array.from({ length: columnCount }, (_, index) => (
          <Skeleton
            key={`header-${index}`}
            className="h-8 min-w-20 flex-1 rounded-sm"
          />
        ))}
      </div>
      {Array.from({ length: rowCount }, (_, rowIndex) => (
        <div key={`row-${rowIndex}`} className="flex gap-px">
          <Skeleton className="h-9 w-10 shrink-0 rounded-sm" />
          {Array.from({ length: columnCount }, (_, colIndex) => (
            <Skeleton
              key={`cell-${rowIndex}-${colIndex}`}
              className="h-9 min-w-20 flex-1 rounded-sm"
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export function EditableDataGrid({
  className,
  columns = EMPTY_COLUMNS,
  rowCount,
  getCellValue,
  onCellChange,
  getCellSeverity,
  getCellHint,
  getBooleanDefault,
  isCellDisabled,
  isCellInherited,
  statusLabel,
  statusTone,
  rowActions,
  emptyMessage = "No rows to edit.",
  fitContent = false,
  structKey,
  rowInvalidation,
  footer,
}: EditableDataGridProps) {
  const { glide } = useGlideDataGrid();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const {
    ref: boundsRef,
    width,
    height: maxHeight,
  } = useElementSize<HTMLDivElement>({
    minHeight: fitContent ? 0 : MIN_GRID_HEIGHT,
  });
  const gridRef = React.useRef<
    import("@glideapps/glide-data-grid").DataEditorRef | null
  >(null);
  const shellRef = React.useRef<HTMLDivElement>(null);
  const portalRef = React.useRef<HTMLDivElement>(null);

  const showStatus = Boolean(statusLabel);
  const showActions = Boolean(rowActions);

  const [view, setView] = React.useState({
    x: 0,
    y: 0,
    width: 0,
    height: 0,
  });
  const [scroll, setScroll] = React.useState({ tx: 0, ty: 0 });
  const [edit, setEdit] = React.useState<{
    col: number;
    row: number;
  } | null>(null);

  const onViewChange = React.useCallback(
    (
      range: { x: number; y: number; width: number; height: number },
      tx = 0,
      ty = 0,
    ) => {
      setView(range);
      setScroll((cur) => (cur.tx === tx && cur.ty === ty ? cur : { tx, ty }));
    },
    [],
  );

  const refreshRowRef = React.useRef<(row: number) => void>(() => {});

  const [columnWidths, setColumnWidths] = React.useState<
    Record<string, number>
  >({});

  const colMap = React.useMemo(
    () => new Map(columns.map((column) => [column.id, column])),
    [columns],
  );

  const editorCols = React.useMemo<GridColumn[]>(() => {
    const defs: GridColumn[] = [];
    if (showStatus) {
      defs.push({
        id: "__status",
        title: "Status",
        width: columnWidths["__status"] ?? STATUS_COLUMN_WIDTH,
      });
    }
    for (const column of columns) {
      defs.push({
        id: column.id,
        title: column.title,
        width: columnWidths[column.id] ?? colWidth(column),
      });
    }
    if (showActions) {
      defs.push({
        id: ACTIONS_COL,
        title: "Actions",
        width: columnWidths[ACTIONS_COL] ?? ACTIONS_COL_W,
      });
    }
    return defs;
  }, [columnWidths, columns, showActions, showStatus]);

  const [gridSelection, setGridSelection] = React.useState<
    import("@glideapps/glide-data-grid").GridSelection | undefined
  >(undefined);

  const activeSelection = gridSelection ?? glide?.emptyGridSelection ?? null;

  const theme = React.useMemo(
    () => gridTheme(isDark, (value) => value),
    [isDark],
  );

  const columnCount = editorCols.length;

  const actionsCol = React.useMemo(() => {
    if (!showActions) return -1;
    return (showStatus ? 1 : 0) + columns.length;
  }, [columns.length, showActions, showStatus]);

  const colIdAt = React.useCallback(
    (col: number) => {
      if (showStatus && col === 0) return null;
      if (showActions && col === actionsCol) return null;
      const offset = showStatus ? 1 : 0;
      return columns[col - offset]?.id ?? null;
    },
    [actionsCol, columns, showActions, showStatus],
  );

  const canEditText = React.useCallback(
    (col: number, row: number) => {
      if (showStatus && col === 0) return false;
      if (showActions && col === actionsCol) return false;
      const colId = colIdAt(col);
      const column = colId ? colMap.get(colId) : undefined;
      if (!colId || !column || column.kind !== "text") return false;
      if (isCellDisabled?.(row, colId)) return false;
      return true;
    },
    [actionsCol, colIdAt, colMap, isCellDisabled, showActions, showStatus],
  );

  const startEdit = React.useCallback(
    (col: number, row: number) => {
      if (!canEditText(col, row)) return;
      setEdit({ col, row });
    },
    [canEditText],
  );

  const refocusGridRef = React.useRef(false);

  const commitEdit = React.useCallback(
    (value: string, refocus = true) => {
      if (!edit) return;
      const colId = colIdAt(edit.col);
      if (!colId) {
        setEdit(null);
        refocusGridRef.current = refocus;
        return;
      }
      onCellChange(edit.row, colId, value);
      paintRow(refreshRowRef, edit.row);
      refocusGridRef.current = refocus;
      setEdit(null);
    },
    [colIdAt, edit, onCellChange],
  );

  const cancelEdit = React.useCallback((refocus = true) => {
    refocusGridRef.current = refocus;
    setEdit(null);
  }, []);

  React.useEffect(() => {
    if (edit === null && refocusGridRef.current) {
      refocusGridRef.current = false;
      gridRef.current?.focus();
    }
  }, [edit]);

  const onEditCell = React.useCallback(
    (cell: Item) => {
      const [col, row] = cell;
      startEdit(col, row);
    },
    [startEdit],
  );

  const editColId = edit ? colIdAt(edit.col) : null;
  const editValue = edit && editColId ? getCellValue(edit.row, editColId) : "";

  const editLook = React.useMemo(() => {
    const severity =
      edit && editColId ? getCellSeverity?.(edit.row, editColId) : undefined;
    const tone = severity ? severityTheme(isDark, severity) : undefined;

    return {
      backgroundColor:
        tone?.bgCell ?? theme.bgCell ?? (isDark ? "#0a0a0a" : "#ffffff"),
      accentColor: theme.accentColor ?? (isDark ? "#4d8edb" : "#1269cf"),
      paddingX: theme.cellHorizontalPadding ?? 8,
      fontSize: theme.editorFontSize ?? "13px",
      fontFamily: theme.fontFamily ?? "sans-serif",
    };
  }, [edit, editColId, getCellSeverity, isDark, theme]);

  const refreshRow = React.useCallback(
    (row: number) => {
      const editor = gridRef.current;
      if (!editor || columnCount === 0) return;
      editor.updateCells(
        Array.from({ length: columnCount }, (_, col) => ({
          cell: [col, row] as Item,
        })),
      );
    },
    [columnCount],
  );

  React.useLayoutEffect(() => {
    refreshRowRef.current = refreshRow;
  });

  React.useEffect(() => {
    const editor = gridRef.current;
    if (
      !editor ||
      !glide ||
      width <= 0 ||
      rowCount === 0 ||
      columnCount === 0
    ) {
      return;
    }

    queueMicrotask(() => {
      const damage: { cell: Item }[] = [];
      for (let row = 0; row < rowCount; row += 1) {
        for (let col = 0; col < columnCount; col += 1) {
          damage.push({ cell: [col, row] });
        }
      }
      gridRef.current?.updateCells(damage);
    });
  }, [columnCount, glide, width, rowCount, structKey]);

  React.useEffect(() => {
    const editor = gridRef.current;
    if (!editor || !rowInvalidation?.rows.length || columnCount === 0) {
      return;
    }

    const damage = rowInvalidation.rows.flatMap((row) =>
      Array.from({ length: columnCount }, (_, col) => ({
        cell: [col, row] as Item,
      })),
    );
    editor.updateCells(damage);
  }, [columnCount, rowInvalidation?.gen, rowInvalidation?.rows]);

  const getCellContent = React.useCallback(
    ([col, row]: Item): GridCell => {
      if (!glide) {
        throw new Error("getCellContent called before Glide loaded");
      }

      const textKind = glide.GridCellKind.Text;

      if (showStatus && col === 0) {
        const label = statusLabel?.(row) ?? "";
        const tone = statusTone?.(row);
        const themeOverride: Partial<Theme> | undefined = tone
          ? severityTheme(isDark, tone)
          : undefined;

        return {
          kind: textKind,
          data: label,
          displayData: label,
          allowOverlay: false,
          readonly: true,
          ...(themeOverride ? { themeOverride } : {}),
        };
      }

      if (showActions && col === actionsCol) {
        return {
          kind: glide.GridCellKind.Custom,
          allowOverlay: false,
          readonly: true,
          copyData: "",
          data: { kind: ACTIONS_CELL_KIND },
        };
      }

      const colId = colIdAt(col);
      const column = colId ? colMap.get(colId) : undefined;

      if (!colId || !column) {
        return {
          kind: textKind,
          data: "",
          displayData: "",
          allowOverlay: false,
          readonly: true,
        };
      }

      const value = getCellValue(row, colId);
      const tone = getCellSeverity?.(row, colId);
      const hint = getCellHint?.(row, colId);
      const inherited = isCellInherited?.(row, colId) ?? !value.trim();
      const disabled = isCellDisabled?.(row, colId) ?? false;
      const themeOverride: Partial<Theme> | undefined = tone
        ? severityTheme(isDark, tone)
        : inherited && column.kind === "boolean"
          ? { textLight: isDark ? "#737373" : "#a3a3a3" }
          : undefined;

      if (column.kind === "boolean") {
        const def = getBooleanDefault?.(row, colId) ?? false;
        const checked = effectiveCsvBool(value, def);
        return {
          kind: glide.GridCellKind.Custom,
          allowOverlay: !disabled,
          readonly: disabled,
          copyData: checked ? "true" : "false",
          data: {
            kind: BOOL_CELL_KIND,
            checked,
            disabled,
            inherited,
          } satisfies BoolCellState,
          ...(themeOverride ? { themeOverride } : {}),
        };
      }

      return {
        kind: textKind,
        data: value,
        displayData: value.trim() ? value : hint?.trim() ? hint : "-",
        allowOverlay: false,
        readonly: disabled,
        ...(themeOverride ? { themeOverride } : {}),
        contentAlign: "left",
      };
    },
    [
      actionsCol,
      colMap,
      getBooleanDefault,
      getCellSeverity,
      getCellHint,
      getCellValue,
      glide,
      isCellDisabled,
      isCellInherited,
      isDark,
      colIdAt,
      statusLabel,
      statusTone,
      showActions,
      showStatus,
    ],
  );

  const onCellEdited = React.useCallback(
    (cell: Item, newValue: GridCell) => {
      if (!glide) return;

      const [col, row] = cell;
      const colId = colIdAt(col);
      const column = colId ? colMap.get(colId) : undefined;

      if (!colId || !column) return;

      if (newValue.kind === glide.GridCellKind.Text && column.kind === "text") {
        if (isCellDisabled?.(row, colId)) return;
        onCellChange(row, colId, newValue.data);
        paintRow(refreshRowRef, row);
        return;
      }

      if (
        newValue.kind === glide.GridCellKind.Custom &&
        (newValue.data as BoolCellState | undefined)?.kind === BOOL_CELL_KIND &&
        column.kind === "boolean"
      ) {
        const def = getBooleanDefault?.(row, colId) ?? false;
        const data = newValue.data as BoolCellState;
        onCellChange(row, colId, toCsvBoolCell(def, data.checked));
        paintRow(refreshRowRef, row);
      }
    },
    [colMap, getBooleanDefault, glide, isCellDisabled, onCellChange, colIdAt],
  );

  const onPaste = React.useCallback(
    (target: Item, values: readonly (readonly string[])[]) => {
      const [targetCol, targetRow] = target;
      if (values.length === 0 || targetRow + values.length > rowCount) {
        return false;
      }

      for (let rowOffset = 0; rowOffset < values.length; rowOffset += 1) {
        const row = targetRow + rowOffset;
        const cells = values[rowOffset] ?? [];
        for (let colOffset = 0; colOffset < cells.length; colOffset += 1) {
          const col = targetCol + colOffset;
          const colId = colIdAt(col);
          if (!colId) return false;
          if (isCellDisabled?.(row, colId)) return false;
        }
      }
      return true;
    },
    [colIdAt, isCellDisabled, rowCount],
  );

  const onColumnResize = React.useCallback(
    (_column: GridColumn, newSize: number, columnIndex: number) => {
      const targetId = editorCols[columnIndex]?.id;
      if (!targetId) return;
      setColumnWidths((current) => ({
        ...current,
        [targetId]: Math.max(MIN_COLUMN_WIDTH, Math.round(newSize)),
      }));
    },
    [editorCols],
  );

  const renderers = React.useMemo(
    () => (showActions ? [boolRenderer, actionsRenderer] : [boolRenderer]),
    [showActions],
  );

  const hasFooter = Boolean(footer);
  const footerReserve = hasFooter ? GRID_FOOTER_HEIGHT : 0;

  const gridWidth = width > 0 ? width : undefined;
  const gridHeight = bodyHeight({
    fitContent,
    rowCount,
    maxHeight,
    footerReserve,
    headerHeight: DEFAULT_HEADER_HEIGHT,
    rowHeight: DEFAULT_ROW_HEIGHT,
    minGridHeight: MIN_GRID_HEIGHT,
  });

  const gridFooter = hasFooter ? (
    <div className="flex shrink-0 flex-wrap items-center gap-2 py-2">
      {footer}
    </div>
  ) : null;

  const gridShell = (
    <>
      <div
        className={cn(
          "bg-background flex w-full flex-col overflow-hidden rounded-lg border",
          !fitContent && "h-full",
        )}
      >
        {rowCount === 0 ? (
          <div
            className={cn(
              "bg-muted/20 text-muted-foreground flex items-center justify-center px-4 py-8 text-center text-sm",
              !fitContent && "min-h-[280px] flex-1",
            )}
            style={fitContent ? { minHeight: 120 } : undefined}
          >
            {emptyMessage}
          </div>
        ) : !glide || !gridWidth ? (
          <div style={{ height: gridHeight }}>
            <GridSkeleton
              columnCount={Math.max(columnCount, 1)}
              rowCount={Math.min(rowCount, 8)}
            />
          </div>
        ) : (
          <div
            ref={shellRef}
            className="relative overflow-hidden"
            style={{ height: gridHeight }}
          >
            <div
              ref={portalRef}
              className="pointer-events-none fixed top-0 left-0 z-9999"
            />
            <glide.DataEditor
              ref={gridRef}
              portalElementRef={portalRef as React.RefObject<HTMLElement>}
              columns={editorCols}
              rows={rowCount}
              getCellContent={getCellContent}
              onCellEdited={onCellEdited}
              onCellClicked={onEditCell}
              onCellActivated={onEditCell}
              onPaste={onPaste}
              onColumnResize={onColumnResize}
              onVisibleRegionChanged={onViewChange}
              customRenderers={renderers}
              rowMarkers="both"
              rowSelectionMode="multi"
              gridSelection={activeSelection ?? glide.emptyGridSelection}
              onGridSelectionChange={setGridSelection}
              getCellsForSelection
              smoothScrollX
              smoothScrollY
              width={gridWidth}
              height={gridHeight}
              theme={theme}
              rowHeight={DEFAULT_ROW_HEIGHT}
              headerHeight={DEFAULT_HEADER_HEIGHT}
              minColumnWidth={MIN_COLUMN_WIDTH}
              keybindings={{ search: false }}
            />
            {showActions && rowActions ? (
              <ActionsLayer
                gridRef={gridRef}
                shellRef={shellRef}
                actionsCol={actionsCol}
                rowCount={rowCount}
                view={view}
                scroll={scroll}
                rowActions={rowActions}
              />
            ) : null}
            <TextEditLayer
              gridRef={gridRef}
              shellRef={shellRef}
              cell={edit}
              view={view}
              scroll={scroll}
              value={editValue}
              look={editLook}
              onCommit={commitEdit}
              onCancel={cancelEdit}
            />
          </div>
        )}
      </div>
      {gridFooter}
    </>
  );

  return (
    <div
      ref={boundsRef}
      data-slot="editable-data-grid"
      className={cn(
        fitContent ? "min-h-0 w-full flex-1" : "relative min-h-[320px] flex-1",
        className,
      )}
    >
      {gridShell}
    </div>
  );
}
