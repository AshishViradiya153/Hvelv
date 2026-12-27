"use client";

import { useMemo, type ComponentProps, type ReactNode, type Ref } from "react";
import type { RowData } from "@tanstack/react-table";

import { type MoveEntry } from "@hvelv/ui/components/dataTable/contentMoveDnd";
import { TableContentMoveRow } from "@hvelv/ui/components/dataTable/contentMoveRow";
import { TableRow } from "@hvelv/ui/components/table";
import { cn } from "@hvelv/ui/lib/utils";
import { type Row } from "@hvelv/ui/types/dataTable";

import { useMoveEnabled, useMoveFolderTarget } from "./Scope";

type MoveFolderRowProps<
  TData extends RowData,
  TFolder extends { id: string },
> = {
  row: Row<TData>;
  folder: TFolder;
  getItem: (original: TData) => MoveEntry;
  children: ReactNode;
  dragEnabled?: boolean | undefined;
  ref?: Ref<HTMLTableRowElement> | undefined;
} & Omit<
  ComponentProps<"tr">,
  | "children"
  | "ref"
  | "onDrop"
  | "onDrag"
  | "onDragStart"
  | "onDragEnd"
  | "onDragOver"
  | "onDragEnter"
  | "onDragLeave"
  | "title"
>;

export function FolderRow<
  TData extends RowData,
  TFolder extends { id: string },
>({
  row,
  folder,
  getItem,
  dragEnabled = true,
  children,
  ref,
  className,
  ...rowProps
}: MoveFolderRowProps<TData, TFolder>) {
  const canContentMove = useMoveEnabled();
  const folderTarget = useMemo(() => ({ id: folder.id }), [folder.id]);
  const { canDrop, onDrop } = useMoveFolderTarget(folderTarget);

  if (!canContentMove) {
    return (
      <TableRow
        ref={ref}
        data-state={row.getIsSelected() ? "selected" : undefined}
        className={cn("group hover:bg-muted/50 transition-colors", className)}
        {...rowProps}
      >
        {children}
      </TableRow>
    );
  }

  return (
    <TableContentMoveRow
      row={row}
      dragEnabled={dragEnabled}
      getItem={getItem}
      folderTarget={folderTarget}
      canDrop={canDrop}
      onDrop={onDrop}
      ref={ref}
      className={className}
      {...rowProps}
    >
      {children}
    </TableContentMoveRow>
  );
}
