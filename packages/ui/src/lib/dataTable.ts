import type { RowData } from "@tanstack/react-table";

import type { Column } from "../types/dataTable";

export const NAME_COLUMN_WIDTH = {
  size: 320,
  minSize: 300,
  maxSize: 320,
  cellClassName: "max-w-full min-w-0 sm:max-w-80",
} as const;

export const NAME_LINK_CLASS =
  "group flex items-center gap-2 underline-offset-3 hover:underline hover:decoration-dotted";

export function getCommonPinningStyles<TData extends RowData>({
  column,
  withBorder = false,
}: {
  column: Column<TData>;
  withBorder?: boolean | undefined;
}): React.CSSProperties {
  const isPinned = column.getIsPinned();
  const isLastStartPinnedColumn =
    isPinned === "start" && column.getIsLastColumn("start");
  const isFirstEndPinnedColumn =
    isPinned === "end" && column.getIsFirstColumn("end");

  return {
    boxShadow: withBorder
      ? isLastStartPinnedColumn
        ? "-4px 0 4px -4px var(--border) inset"
        : isFirstEndPinnedColumn
          ? "4px 0 4px -4px var(--border) inset"
          : undefined
      : undefined,
    left: isPinned === "start" ? `${column.getStart("start")}px` : undefined,
    right: isPinned === "end" ? `${column.getAfter("end")}px` : undefined,
    opacity: isPinned ? 0.97 : 1,
    position: isPinned ? "sticky" : "relative",
    background: "var(--background)",
    width: column.getSize(),
    zIndex: isPinned ? 1 : undefined,
  };
}
