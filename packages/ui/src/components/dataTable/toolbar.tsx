"use client";

import * as React from "react";
import type { RowData } from "@tanstack/react-table";

import { X } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";
import type { Column, Table } from "@hvelv/ui/types/dataTable";

import { Button } from "../button";
import { Input } from "../input";
import { Separator } from "../separator";
import { TableDateFilter } from "./dateFilter";
import { TableFacetedFilter } from "./facetedFilter";
import { TableSliderFilter } from "./sliderFilter";
import { TableViewOptions } from "./viewOptions";

interface TableToolbarProps<
  TData extends RowData,
> extends React.ComponentProps<"div"> {
  readonly table: Table<TData>;
  readonly end?: React.ReactNode | undefined;
  readonly disabled?: boolean | undefined;
}

function filterStringValue(column: { getFilterValue: () => unknown }): string {
  const value = column.getFilterValue();
  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : "";
}

export function TableToolbar<TData extends RowData>({
  table,
  end,
  children,
  disabled = false,
  className,
  ...props
}: TableToolbarProps<TData>) {
  const isFiltered = table.state.columnFilters.length > 0;

  const columns = React.useMemo(
    () => table.getAllColumns().filter((column) => column.getCanFilter()),
    [table],
  );

  const onReset = React.useCallback(() => {
    table.resetColumnFilters();
  }, [table]);

  return (
    <div
      role="toolbar"
      aria-orientation="horizontal"
      aria-disabled={disabled || undefined}
      className={cn(
        "flex w-full items-start justify-between gap-2",
        disabled && "opacity-60",
        className,
      )}
      {...props}
    >
      <fieldset disabled={disabled} className="contents">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          {columns.map((column) => (
            <TableToolbarFilter key={column.id} column={column} />
          ))}
          {isFiltered && (
            <Button
              aria-label="Reset filters"
              variant="outline"
              className="border-dashed"
              icon={<X />}
              text="Reset"
              onClick={onReset}
            />
          )}
          {end ? <Separator orientation="vertical" className="h-6!" /> : null}
          {end}
        </div>
        <div className="flex items-center gap-2">
          {children}
          <TableViewOptions table={table} align="end" disabled={disabled} />
        </div>
      </fieldset>
    </div>
  );
}
interface TableToolbarFilterProps<TData extends RowData> {
  readonly column: Column<TData>;
}

function TableToolbarFilter<TData extends RowData>({
  column,
}: TableToolbarFilterProps<TData>) {
  {
    const columnMeta = column.columnDef.meta;

    const onFilterRender = React.useCallback(() => {
      if (!columnMeta?.variant) return null;

      switch (columnMeta.variant) {
        case "text":
          return (
            <Input
              placeholder={columnMeta.placeholder ?? columnMeta.label}
              value={filterStringValue(column)}
              onChange={(event) => column.setFilterValue(event.target.value)}
              className="h-8 w-40 lg:w-56"
            />
          );

        case "number":
          return (
            <div className="relative">
              <Input
                type="number"
                inputMode="numeric"
                placeholder={columnMeta.placeholder ?? columnMeta.label}
                value={filterStringValue(column)}
                onChange={(event) => column.setFilterValue(event.target.value)}
                className={cn("h-8 w-[120px]", columnMeta.unit && "pr-8")}
              />
              {columnMeta.unit && (
                <span className="bg-accent text-muted-foreground absolute top-0 right-0 bottom-0 flex items-center rounded-r-md px-2 text-sm">
                  {columnMeta.unit}
                </span>
              )}
            </div>
          );

        case "range":
          return (
            <TableSliderFilter
              column={column}
              title={columnMeta.label ?? column.id}
            />
          );

        case "date":
        case "dateRange":
          return (
            <TableDateFilter
              column={column}
              title={columnMeta.label ?? column.id}
              multiple={columnMeta.variant === "dateRange"}
            />
          );

        case "select":
        case "multiSelect":
          return (
            <TableFacetedFilter
              key={column.id}
              column={column}
              title={columnMeta.label ?? column.id}
              options={columnMeta.options ?? []}
              multiple={columnMeta.variant === "multiSelect"}
              onSearchChange={columnMeta.onSearchChange}
              optionsTruncatedHint={columnMeta.optionsTruncatedHint}
            />
          );

        case "boolean":
          // Boolean columns render no toolbar filter (previously the
          // implicit default); made explicit for exhaustiveness.
          return null;

        default:
          return null;
      }
    }, [column, columnMeta]);

    return onFilterRender();
  }
}
