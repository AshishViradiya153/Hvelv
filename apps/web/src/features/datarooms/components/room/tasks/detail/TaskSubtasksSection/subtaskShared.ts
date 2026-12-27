import type { BoardSubtaskRecord } from "@/lib/actions/board";

export const subtaskListContainerClass =
  "border-border overflow-hidden rounded-md border";

export const subtaskListClass =
  "divide-border m-0 flex list-none flex-col divide-y p-0";

export const subtaskRowClass =
  "hover:bg-muted/40 group flex items-center gap-1.5 px-1 py-1.5 transition-colors";

export const subtaskDragHandleClass =
  "text-muted-foreground hover:text-foreground hover:bg-muted/60 flex shrink-0 cursor-grab touch-none items-center justify-center rounded-sm p-0.5 active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-50";

export function isSubtaskComplete(status: BoardSubtaskRecord["status"]) {
  return status === "COMPLETE";
}
