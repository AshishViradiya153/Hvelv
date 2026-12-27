"use client";

import type { MouseEvent as ReactMouseEvent, ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";

import {
  ContextMenu,
  ContextMenuTrigger,
} from "@hvelv/ui/components/contextMenu";
import { type MoveEntry } from "@hvelv/ui/components/dataTable/contentMoveDnd";
import { TableContentMoveRow } from "@hvelv/ui/components/dataTable/contentMoveRow";
import { TableRowsSkeleton } from "@hvelv/ui/components/dataTable/dtSkeleton";
import { flexRender } from "@hvelv/ui/components/dataTable/index";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { GripVertical } from "@hvelv/ui/components/icons";
import {
  Sortable,
  SortableContent,
  SortableItem,
  SortableOverlay,
} from "@hvelv/ui/components/sortable";
import { PinnedTableCell, TableBody } from "@hvelv/ui/components/table";
import type { Row, Table } from "@hvelv/ui/types/dataTable";

import type { ContentNodeRow } from "@/features/content/server/queries/shared/contentNodes";
import { FolderRow } from "@/features/folders";

import {
  toFolderItem,
  type ContentTableRow,
} from "./hooks/useContentTableColumns";

type ContentTableBodyProps = {
  table: Table<ContentTableRow>;
  canReorder: boolean;
  displayItems: ContentNodeRow[];
  onSortableMove: (event: { activeIndex: number; overIndex: number }) => void;
  isReorderSaving?: boolean | undefined;
  canContentMove: boolean;
  isDataroom: boolean;
  getMoveItem: (row: ContentTableRow) => MoveEntry;
  actionBar: ReactNode;
  toolbar: ReactNode;
  isLoading?: boolean | undefined;
  isFetching?: boolean | undefined;
  skeletonRowCount?: number | undefined;
  emptyState?: ReactNode | undefined;
  /** Cross-page selection: show the action bar even with no page-local picks. */
  actionBarVisible?: boolean | undefined;
  /** Per-row right-click menu content (same actions as the `...` menus). */
  renderRowContextMenu?: ((item: ContentNodeRow) => ReactNode) | undefined;
};

function rowCells(row: Row<ContentTableRow>) {
  return row.getVisibleCells().map((cell) => (
    <PinnedTableCell key={cell.id} column={cell.column}>
      {flexRender(cell.column.columnDef.cell, cell.getContext())}
    </PinnedTableCell>
  ));
}

function ContentMoveAwareRow({
  row,
  canContentMove,
  isDataroom,
  getMoveItem,
  sortable,
  sortableDisabled,
  renderRowContextMenu,
  onRowContextSelect,
}: {
  row: Row<ContentTableRow>;
  canContentMove: boolean;
  isDataroom: boolean;
  getMoveItem: (row: ContentTableRow) => MoveEntry;
  sortable: boolean;
  sortableDisabled?: boolean | undefined;
  renderRowContextMenu?: ((item: ContentNodeRow) => ReactNode) | undefined;
  onRowContextSelect?: ((row: Row<ContentTableRow>) => void) | undefined;
}) {
  const cells = rowCells(row);
  const item = row.original;
  const wrap = (node: ReactNode) =>
    sortable ? (
      <SortableItem
        key={row.id}
        value={item.nodeId}
        asChild
        disabled={sortableDisabled}
      >
        {node}
      </SortableItem>
    ) : (
      node
    );

  const contextMenu = renderRowContextMenu?.(item);
  const onContextMenu = contextMenu
    ? () => onRowContextSelect?.(row)
    : undefined;
  // Right-click inside an inline editor keeps the native editing menu.
  const onContextMenuCapture = contextMenu
    ? (event: ReactMouseEvent<HTMLElement>) => {
        const target = event.target as HTMLElement | null;
        if (
          target?.closest(
            'input, textarea, select, [contenteditable="true"], [role="textbox"]',
          )
        ) {
          event.stopPropagation();
        }
      }
    : undefined;

  const rowElement =
    item.kind === "folder" ? (
      <FolderRow
        row={row}
        folder={toFolderItem(item, isDataroom)}
        getItem={getMoveItem}
        dragEnabled={canContentMove}
        onContextMenu={onContextMenu}
        onContextMenuCapture={onContextMenuCapture}
      >
        {cells}
      </FolderRow>
    ) : (
      <TableContentMoveRow
        row={row}
        dragEnabled={canContentMove}
        getItem={getMoveItem}
        onContextMenu={onContextMenu}
        onContextMenuCapture={onContextMenuCapture}
        className={
          item.kind === "section" ? "bg-muted/30 hover:bg-muted/40" : undefined
        }
      >
        {cells}
      </TableContentMoveRow>
    );

  const sortableElement = wrap(rowElement);
  if (!contextMenu) return sortableElement;
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{sortableElement}</ContextMenuTrigger>
      {contextMenu}
    </ContextMenu>
  );
}

export function Body({
  table,
  canReorder,
  displayItems,
  onSortableMove,
  isReorderSaving = false,
  canContentMove,
  isDataroom,
  getMoveItem,
  actionBar,
  toolbar,
  isLoading = false,
  isFetching = false,
  skeletonRowCount = 10,
  emptyState,
  actionBarVisible,
  renderRowContextMenu,
}: ContentTableBodyProps) {
  const { t } = useLingui();
  const tableBody = ({ children }: { children: ReactNode }) => {
    const body = (
      <TableBody aria-busy={isLoading || undefined}>
        {isLoading ? (
          <TableRowsSkeleton
            columnCount={table.getVisibleLeafColumns().length}
            rowCount={skeletonRowCount}
          />
        ) : (
          children
        )}
      </TableBody>
    );
    return canReorder ? (
      <SortableContent asChild withoutSlot>
        {body}
      </SortableContent>
    ) : (
      body
    );
  };

  const tableNode = (
    <DataTable
      table={table}
      aria-busy={isLoading || isFetching || undefined}
      renderTableBody={canReorder || isLoading ? tableBody : undefined}
      renderCustomRow={(row) => (
        <ContentMoveAwareRow
          row={row}
          canContentMove={canContentMove}
          isDataroom={isDataroom}
          getMoveItem={getMoveItem}
          sortable={canReorder}
          sortableDisabled={isReorderSaving}
          renderRowContextMenu={renderRowContextMenu}
          onRowContextSelect={(selectedRow) => {
            // Drive-style: right-clicking an unselected row selects it alone
            // so the menu acts on that row; selected rows keep the selection.
            if (!selectedRow.getIsSelected()) {
              table.setRowSelection({ [selectedRow.id]: true });
            }
          }}
        />
      )}
      actionBar={actionBar}
      actionBarVisible={actionBarVisible}
      emptyState={emptyState}
    >
      {toolbar}
      {isLoading ? (
        <span role="status" className="sr-only">
          {t`Loading content…`}
        </span>
      ) : null}
    </DataTable>
  );

  if (!canReorder) {
    return tableNode;
  }

  return (
    <Sortable<ContentNodeRow>
      value={displayItems}
      getItemValue={(item: ContentNodeRow) => item.nodeId}
      onMove={onSortableMove}
      orientation="vertical"
      mouseActivationDistance={8}
    >
      {tableNode}
      <SortableOverlay>
        {({ value }) => {
          const dragged = displayItems.find((entry) => entry.nodeId === value);
          if (!dragged) return null;
          return (
            <div className="bg-card border-border flex w-full items-center gap-2 rounded-md border px-3 py-2 shadow-lg">
              <GripVertical
                className="text-muted-foreground size-4 shrink-0"
                aria-hidden
              />
              <span className="line-clamp-1 min-w-0 flex-1 text-sm font-medium">
                {dragged.name}
              </span>
            </div>
          );
        }}
      </SortableOverlay>
    </Sortable>
  );
}
