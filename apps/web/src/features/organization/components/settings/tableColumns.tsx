"use client";

import type { ReactNode } from "react";
import type { RowData } from "@tanstack/react-table";

import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import type { ColumnDef, Row } from "@hvelv/ui/types/dataTable";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";

export function createdAtColumn<TData extends { createdAt: Date | string }>({
  label,
}: {
  label: string;
}): ColumnDef<TData> {
  return {
    id: "createdAt",
    accessorKey: "createdAt",
    size: 150,
    minSize: 120,
    maxSize: 200,
    header: ({ column }) => <TableColumnHeader column={column} label={label} />,
    cell: ({ row }) => (
      <FormattedDateTime
        date={row.original.createdAt}
        className="text-muted-foreground text-sm"
      />
    ),
    enableSorting: true,
  };
}

export function nameColumn<TData extends RowData>({
  label,
  cell,
  placeholder,
  accessorKey = "name",
}: {
  label: string;
  accessorKey?: string | undefined;
  placeholder: string;
  cell: (row: Row<TData>) => ReactNode;
}): ColumnDef<TData> {
  return {
    id: "name",
    accessorKey,
    size: 300,
    minSize: 200,
    maxSize: 500,
    header: ({ column }) => <TableColumnHeader column={column} label={label} />,
    cell: ({ row }) => cell(row),
    enableColumnFilter: true,
    enableSorting: true,
    meta: {
      label,
      variant: "text" as const,
      placeholder,
    },
  };
}
