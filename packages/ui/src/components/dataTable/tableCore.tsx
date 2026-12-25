"use client";

import * as React from "react";
import { Fragment, useCallback } from "react";
import {
  flexRender as tanstackFlexRender,
  type RowData,
} from "@tanstack/react-table";

import { getCommonPinningStyles } from "@hvelv/ui/lib/dataTable";
import { cn } from "@hvelv/ui/lib/utils";

import type { Row, Table as TanstackTable } from "../../types/dataTable";
import {
  PinnedTableCell,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../table";
import { TableRowsSkeleton } from "./dtSkeleton";
import { TablePagination } from "./pagination";

function AnimatedExpandedRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-muted/30 grid w-full overflow-hidden">
      <div className="overflow-hidden">
        <div className="p-3">{children}</div>
      </div>
    </div>
  );
}

interface DataTableProps<
  TData extends RowData,
> extends React.ComponentProps<"div"> {
  readonly table: TanstackTable<TData>;
  readonly actionBar?: React.ReactNode | undefined;
  /** Overrides the default current-page selection gate (cross-page hosts pass their true count > 0). */
  readonly actionBarVisible?: boolean | undefined;

  readonly enableExpanding?: boolean | undefined;
  readonly expandedRows?: Set<string> | undefined;
  readonly onExpandedRowsChange?:
    ((expandedRows: Set<string>) => void) | undefined;
  readonly renderExpandedRow?:
    ((row: Row<TData>) => React.ReactNode | undefined) | undefined;
  readonly getRowId?: ((row: TData) => string) | undefined;

  readonly renderCustomRow?:
    ((row: Row<TData>) => React.ReactNode | null) | undefined;
  readonly renderTableBody?:
    ((props: { children: React.ReactNode }) => React.ReactNode) | undefined;
  readonly isLoading?: boolean | undefined;
  readonly skeletonRowCount?: number | undefined;
  readonly hidePagination?: boolean | undefined;
  readonly showLastPage?: boolean | undefined;
  readonly emptyState?: React.ReactNode | undefined;
  readonly pageSizeOptions?: readonly number[] | undefined;
}

function renderCells<TData extends RowData>(row: Row<TData>) {
  return row.getVisibleCells().map((cell) => (
    <PinnedTableCell
      key={cell.id}
      column={cell.column}
      className={cell.column.columnDef.meta?.cellClassName}
    >
      {tanstackFlexRender(cell.column.columnDef.cell, cell.getContext())}
    </PinnedTableCell>
  ));
}

function ExpandedSection<TData extends RowData>({
  row,
  columnCount,
  renderExpandedRow,
}: {
  row: Row<TData>;
  columnCount: number;
  renderExpandedRow?:
    ((row: Row<TData>) => React.ReactNode | undefined) | undefined;
}) {
  return (
    <TableRow className="border-border border-y">
      <TableCell colSpan={columnCount} className="p-0">
        <AnimatedExpandedRow>{renderExpandedRow?.(row)}</AnimatedExpandedRow>
      </TableCell>
    </TableRow>
  );
}

interface DataTableRowProps<TData extends RowData> {
  readonly row: Row<TData>;
  readonly isExpanded: boolean;
  readonly selected: boolean;
  readonly enableExpanding: boolean;
  readonly columnCount: number;
  readonly renderExpandedRow?:
    ((row: Row<TData>) => React.ReactNode | undefined) | undefined;
  readonly renderCustomRow?:
    ((row: Row<TData>) => React.ReactNode | null) | undefined;
}

const DataTableRow = React.memo(
  function DataTableRow<TData extends RowData>({
    row,
    isExpanded,
    selected,
    columnCount,
    renderExpandedRow,
    renderCustomRow,
  }: DataTableRowProps<TData>) {
    const customRow = renderCustomRow?.(row);

    if (customRow) {
      return (
        <Fragment>
          {customRow}
          {isExpanded && renderExpandedRow ? (
            <ExpandedSection
              row={row}
              columnCount={columnCount}
              renderExpandedRow={renderExpandedRow}
            />
          ) : null}
        </Fragment>
      );
    }

    return (
      <Fragment>
        <TableRow
          data-state={selected && "selected"}
          className={isExpanded ? "border-b-0" : ""}
        >
          {renderCells(row)}
        </TableRow>
        {isExpanded && renderExpandedRow ? (
          <ExpandedSection
            row={row}
            columnCount={columnCount}
            renderExpandedRow={renderExpandedRow}
          />
        ) : null}
      </Fragment>
    );
  },
  (prev, next) =>
    prev.row === next.row &&
    prev.isExpanded === next.isExpanded &&
    prev.selected === next.selected &&
    prev.enableExpanding === next.enableExpanding &&
    prev.renderExpandedRow === next.renderExpandedRow &&
    prev.renderCustomRow === next.renderCustomRow &&
    prev.columnCount === next.columnCount,
) as <TData extends RowData>(
  props: DataTableRowProps<TData>,
) => React.ReactElement;

export function DataTable<TData extends RowData>({
  table,
  actionBar,
  actionBarVisible,
  children,
  className,
  enableExpanding = false,
  expandedRows: controlledExpandedRows,
  onExpandedRowsChange,
  renderExpandedRow,
  getRowId,
  renderCustomRow,
  renderTableBody,
  isLoading = false,
  skeletonRowCount,
  hidePagination = false,
  showLastPage = true,
  emptyState,
  pageSizeOptions,
  ...props
}: DataTableProps<TData>) {
  const [internalExpandedRows] = React.useState<Set<string>>(new Set());

  const expandedRows = controlledExpandedRows ?? internalExpandedRows;

  const columnCount = table.getVisibleLeafColumns().length;
  const bodyRenderer = isLoading
    ? () => (
        <TableBody aria-busy="true">
          <TableRowsSkeleton
            columnCount={columnCount}
            rowCount={skeletonRowCount}
          />
        </TableBody>
      )
    : renderTableBody;

  const getRowIdentifier = useCallback(
    (row: Row<TData>): string => (getRowId ? getRowId(row.original) : row.id),
    [getRowId],
  );

  const renderRow = (row: Row<TData>) => {
    const rowId = getRowIdentifier(row);
    const isExpanded = enableExpanding && expandedRows.has(rowId);

    return (
      <DataTableRow
        key={row.id}
        row={row}
        isExpanded={isExpanded}
        selected={row.getIsSelected()}
        enableExpanding={enableExpanding}
        columnCount={columnCount}
        renderExpandedRow={renderExpandedRow}
        renderCustomRow={renderCustomRow}
      />
    );
  };

  return (
    <div
      className={cn(
        "flex w-full flex-col space-y-2.5 overflow-auto",
        className,
      )}
      {...props}
    >
      {children}

      <div className="overflow-hidden rounded-lg border">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const sortDirection = header.column.getIsSorted();
                  const canSort = header.column.getCanSort();
                  return (
                    <TableHead
                      key={header.id}
                      colSpan={header.colSpan}
                      scope="col"
                      aria-sort={
                        canSort
                          ? sortDirection === "asc"
                            ? "ascending"
                            : sortDirection === "desc"
                              ? "descending"
                              : "none"
                          : undefined
                      }
                      style={{
                        ...getCommonPinningStyles({
                          column: header.column,
                        }),
                        zIndex: header.column.getIsPinned() ? 2 : undefined,
                      }}
                    >
                      {header.isPlaceholder
                        ? null
                        : tanstackFlexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>

          {bodyRenderer ? (
            bodyRenderer({
              children:
                table.getRowModel().rows.length > 0 ? (
                  table.getRowModel().rows.map(renderRow)
                ) : emptyState === null ? null : (
                  <TableRow>
                    <TableCell
                      colSpan={columnCount}
                      align="center"
                      className={emptyState ? "p-0" : "h-24 text-center"}
                    >
                      {emptyState ?? (
                        <span className="text-muted-foreground text-sm">
                          No results.
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ),
            })
          ) : (
            <TableBody>
              {table.getRowModel().rows.length ? (
                table.getRowModel().rows.map(renderRow)
              ) : emptyState === null ? null : (
                <TableRow>
                  <TableCell
                    colSpan={columnCount}
                    className={emptyState ? "p-0" : "h-24 text-center"}
                  >
                    {emptyState ?? (
                      <span className="text-muted-foreground text-sm">
                        No results.
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          )}
        </Table>
      </div>

      <div className="flex flex-col gap-2.5">
        {!hidePagination && table.getPageCount() > 1 && (
          <TablePagination
            table={table}
            pageSizeOptions={pageSizeOptions ? [...pageSizeOptions] : undefined}
            showLastPage={showLastPage}
          />
        )}

        {actionBar &&
          (actionBarVisible ??
            table.getFilteredSelectedRowModel().rows.length > 0) &&
          actionBar}
      </div>
    </div>
  );
}
