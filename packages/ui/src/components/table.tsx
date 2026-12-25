"use client";

import type * as React from "react";
import type { RowData } from "@tanstack/react-table";

import type { Column } from "@hvelv/ui/types/dataTable";

import { getCommonPinningStyles } from "../lib/dataTable";
import { cn } from "../lib/utils";

function Table({ className, ...props }: React.ComponentProps<"table">) {
  return (
    <div
      data-slot="table-container"
      className="relative w-full overflow-x-auto"
    >
      <table
        data-slot="table"
        className={cn("w-full caption-bottom text-sm", className)}
        {...props}
      />
    </div>
  );
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn("[&_tr]:border-b", className)}
      {...props}
    />
  );
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-0", className)}
      {...props}
    />
  );
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "border-b transition-colors",
        "hover:bg-muted/50",
        "data-[state=selected]:bg-muted",
        className,
      )}
      {...props}
    />
  );
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "text-muted-foreground h-10 px-2 text-left align-middle font-medium whitespace-nowrap",
        className,
      )}
      {...props}
    />
  );
}

function TableCell({
  className,
  align = "left",
  children,
  ...props
}: Omit<React.ComponentProps<"td">, "align"> & {
  align?: "left" | "center" | "right" | undefined;
}) {
  return (
    <td
      data-slot="table-cell"
      className={cn("p-2 align-middle whitespace-nowrap", className)}
      {...props}
    >
      <div
        className={cn(
          "flex min-h-10 items-center",
          align === "center"
            ? "justify-center"
            : align === "right"
              ? "justify-end"
              : "justify-start",
        )}
      >
        {children}
      </div>
    </td>
  );
}

function PinnedTableCell<TData extends RowData>({
  column,
  withBorder = false,
  className,
  style,
  children,
  ...props
}: Omit<React.ComponentProps<"td">, "align"> & {
  column: Column<TData>;
  withBorder?: boolean | undefined;
}) {
  return (
    <TableCell
      className={className}
      style={{
        ...getCommonPinningStyles({ column, withBorder }),
        ...style,
      }}
      align={column.columnDef.meta?.align}
      {...props}
    >
      {children}
    </TableCell>
  );
}

export {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  PinnedTableCell,
};
