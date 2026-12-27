import type { RowData } from "@tanstack/react-table";

import type { Row } from "@hvelv/ui/types/dataTable";

const CONTENT_MOVE_DND_TYPE = "content-move" as const;

type MoveEntryType = "folder" | "document";

export interface MoveEntry {
  itemType: MoveEntryType;
  id: string;
  name: string;
  nodeId?: string | undefined;
}

export interface MoveDragPayload {
  type: typeof CONTENT_MOVE_DND_TYPE;
  items: MoveEntry[];
}

export interface MoveFolderTarget {
  id: string | null;
}

let folderSelection: MoveEntry[] = [];
let documentSelection: MoveEntry[] = [];

function areMoveSelectionsEqual(a: MoveEntry[], b: MoveEntry[]): boolean {
  if (a.length !== b.length) return false;

  for (let index = 0; index < a.length; index += 1) {
    const left = a[index];
    const right = b[index];
    if (!left || !right) return false;
    if (
      left.id !== right.id ||
      left.itemType !== right.itemType ||
      left.name !== right.name ||
      left.nodeId !== right.nodeId
    ) {
      return false;
    }
  }

  return true;
}

function combinedMoveSelection(): MoveEntry[] {
  return [...folderSelection, ...documentSelection];
}

export function setMoveFolderSelection(items: MoveEntry[]): void {
  if (areMoveSelectionsEqual(folderSelection, items)) return;
  folderSelection = items;
}

export function setMoveDocumentSelection(items: MoveEntry[]): void {
  if (areMoveSelectionsEqual(documentSelection, items)) return;
  documentSelection = items;
}

export function clearMoveSelection(): void {
  folderSelection = [];
  documentSelection = [];
}

type DragListener = () => void;

let activePayload: MoveDragPayload | null = null;
const dragListeners = new Set<DragListener>();

export function subscribeMoveDrag(listener: DragListener): () => void {
  dragListeners.add(listener);
  return () => {
    dragListeners.delete(listener);
  };
}

export function setMoveDragPayload(payload: MoveDragPayload | null): void {
  activePayload = payload;
  for (const listener of dragListeners) {
    listener();
  }
}

export function combinedMovePayload<TData extends RowData>(
  row: Row<TData>,
  getItem?: (original: TData) => MoveEntry,
): MoveDragPayload | null {
  if (row.getIsSelected()) {
    const selected = combinedMoveSelection();
    if (selected.length > 0) {
      return { type: CONTENT_MOVE_DND_TYPE, items: selected };
    }
  }

  if (getItem) {
    const single = getItem(row.original);
    return { type: CONTENT_MOVE_DND_TYPE, items: [single] };
  }

  return null;
}

export function isMoveDragPayload(data: unknown): data is MoveDragPayload {
  return (
    typeof data === "object" &&
    data !== null &&
    "type" in data &&
    data.type === CONTENT_MOVE_DND_TYPE &&
    "items" in data &&
    Array.isArray((data as MoveDragPayload).items)
  );
}

export function isMoveEntryInDrag(itemId: string | undefined): boolean {
  if (!itemId || !activePayload) return false;
  return activePayload.items.some((item) => item.id === itemId);
}
