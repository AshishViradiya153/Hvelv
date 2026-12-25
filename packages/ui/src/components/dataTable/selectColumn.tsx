"use client";

import type { RowData } from "@tanstack/react-table";

import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { Checkbox } from "../checkbox";

export type SelectColumnOptions<TData extends RowData> = {
  labels: { all: string; row: string };
  size?: number | undefined;
  disabled?: boolean | undefined;
  canSelect?: ((original: TData) => boolean) | undefined;
  isolatePointer?: boolean | undefined;
};

function CenteredCheckbox({
  isolatePointer,
  children,
}: {
  isolatePointer?: boolean | undefined;
  children: React.ReactNode;
}) {
  return (
    <div
      className="flex min-h-10 w-full items-center justify-center"
      {...(isolatePointer
        ? {
            "data-no-drag": "true",
            onPointerDown: (event: React.PointerEvent) =>
              event.stopPropagation(),
            onClick: (event: React.MouseEvent) => event.stopPropagation(),
          }
        : {})}
    >
      {children}
    </div>
  );
}

export function createSelectColumn<TData extends RowData>({
  labels,
  size = 40,
  disabled,
  canSelect = () => true,
  isolatePointer,
}: SelectColumnOptions<TData>): ColumnDef<TData> {
  return {
    id: "select",
    size,
    minSize: size,
    maxSize: size,
    header: ({ table }) => {
      const selectable = table
        .getRowModel()
        .rows.filter((row) => canSelect(row.original));
      const selected = selectable.filter((row) => row.getIsSelected());
      const allSelected =
        selectable.length > 0 && selected.length === selectable.length;

      const checkbox = (
        <Checkbox
          checked={allSelected || (selected.length > 0 && "indeterminate")}
          onCheckedChange={(value: boolean) => {
            // One merged write: keep other pages' selections; per-row toggles
            // are O(n²).
            const next = { ...table.store.state.rowSelection };
            const selected = Boolean(value);
            for (const row of selectable) {
              if (selected) {
                next[row.id] = true;
              } else {
                delete next[row.id];
              }
            }
            table.setRowSelection(next);
          }}
          disabled={disabled}
          aria-label={labels.all}
        />
      );

      return (
        <CenteredCheckbox isolatePointer={isolatePointer}>
          {checkbox}
        </CenteredCheckbox>
      );
    },
    cell: ({ row }) => {
      const checkbox = (
        <Checkbox
          checked={row.getIsSelected()}
          onCheckedChange={(value: boolean) => row.toggleSelected(!!value)}
          disabled={disabled || !canSelect(row.original)}
          aria-label={labels.row}
        />
      );

      return (
        <CenteredCheckbox isolatePointer={isolatePointer}>
          {checkbox}
        </CenteredCheckbox>
      );
    },
    enableSorting: false,
    enableHiding: false,
    meta: { align: "center" },
  };
}
