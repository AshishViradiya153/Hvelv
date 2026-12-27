"use client";

import { flexRender } from "@hvelv/ui/components/dataTable/index";
import { SortableItem } from "@hvelv/ui/components/sortable";
import { PinnedTableCell, TableRow } from "@hvelv/ui/components/table";
import type { Row } from "@hvelv/ui/types/dataTable";

import type { Task } from "@/features/datarooms/lib";

export function renderTaskRow({
  row,
  canReorder,
  isReorderSaving,
}: {
  row: Row<Task>;
  canReorder: boolean;
  isReorderSaving: boolean;
}) {
  const cells = row.getVisibleCells().map((cell) => (
    <PinnedTableCell
      key={cell.id}
      className={cell.column.columnDef.meta?.cellClassName} // eslint-disable-line shadcn/require-static-classes -- opaque forwarded class
      column={cell.column}
    >
      {flexRender(cell.column.columnDef.cell, cell.getContext())}
    </PinnedTableCell>
  ));
  if (!canReorder) return <TableRow key={row.id}>{cells}</TableRow>;
  return (
    <SortableItem
      key={row.id}
      value={row.original.id}
      asChild
      disabled={isReorderSaving}
    >
      <TableRow>{cells}</TableRow>
    </SortableItem>
  );
}
