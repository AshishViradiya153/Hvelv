"use client";

import * as React from "react";
import { type DataEditorRef, type Rectangle } from "@glideapps/glide-data-grid";

import { Copy, Trash2 } from "@hvelv/ui/components/icons";

import { Button } from "../components/button";

export interface RowActions {
  onDuplicate: (row: number) => void;
  onRemove: (row: number) => void;
  duplicateLabel?: string | undefined;
  removeLabel?: string | undefined;
}

interface Slot {
  row: number;
  left: number;
  top: number;
  width: number;
  height: number;
}

function sameSlots(a: Slot[], b: Slot[]) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const left = a[i];
    const right = b[i];
    if (!left || !right) return false;
    if (
      left.row !== right.row ||
      left.left !== right.left ||
      left.top !== right.top ||
      left.width !== right.width ||
      left.height !== right.height
    ) {
      return false;
    }
  }
  return true;
}

function validRect(left: number, top: number, width: number, height: number) {
  return (
    Number.isFinite(left) &&
    Number.isFinite(top) &&
    Number.isFinite(width) &&
    Number.isFinite(height) &&
    width > 0 &&
    height > 0
  );
}

function measureSlots(
  gridRef: React.RefObject<DataEditorRef | null>,
  shellRef: React.RefObject<HTMLElement | null>,
  actionsCol: number,
  rowCount: number,
  view: Rectangle,
): Slot[] {
  const shell = shellRef.current;
  const grid = gridRef.current;
  if (
    !shell ||
    !grid ||
    actionsCol < 0 ||
    rowCount === 0 ||
    view.width <= 0 ||
    view.height <= 0
  ) {
    return [];
  }

  const shellBox = shell.getBoundingClientRect();
  if (
    !Number.isFinite(shellBox.x) ||
    !Number.isFinite(shellBox.y) ||
    shellBox.width <= 0 ||
    shellBox.height <= 0
  ) {
    return [];
  }

  const first = Math.max(0, view.y);
  const last = Math.min(rowCount - 1, view.y + Math.max(view.height, 1) - 1);
  const slots: Slot[] = [];

  for (let row = first; row <= last; row += 1) {
    const bounds = grid.getBounds(actionsCol, row);
    if (!bounds) continue;

    const left = bounds.x - shellBox.x;
    const top = bounds.y - shellBox.y;
    const { width, height } = bounds;

    if (!validRect(left, top, width, height)) continue;
    if (top + height < 0 || top > shellBox.height) continue;

    slots.push({ row, left, top, width, height });
  }

  return slots;
}

function useActionSlots(
  gridRef: React.RefObject<DataEditorRef | null>,
  shellRef: React.RefObject<HTMLElement | null>,
  actionsCol: number,
  rowCount: number,
  view: Rectangle,
  scroll: { tx: number; ty: number },
) {
  const [slots, setSlots] = React.useState<Slot[]>([]);

  React.useLayoutEffect(() => {
    let frame = 0;
    let cancelled = false;

    const sync = () => {
      if (cancelled) return;
      const next = measureSlots(gridRef, shellRef, actionsCol, rowCount, view);
      setSlots((cur) => (sameSlots(cur, next) ? cur : next));
      frame = requestAnimationFrame(sync);
    };

    frame = requestAnimationFrame(sync);

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [actionsCol, gridRef, rowCount, scroll, shellRef, view]);

  return slots;
}

interface ActionsLayerProps {
  readonly gridRef: React.RefObject<DataEditorRef | null>;
  readonly shellRef: React.RefObject<HTMLElement | null>;
  readonly actionsCol: number;
  readonly rowCount: number;
  readonly view: Rectangle;
  readonly scroll: { tx: number; ty: number };
  readonly rowActions: RowActions;
}

export function ActionsLayer({
  gridRef,
  shellRef,
  actionsCol,
  rowCount,
  view,
  scroll,
  rowActions,
}: ActionsLayerProps) {
  const slots = useActionSlots(
    gridRef,
    shellRef,
    actionsCol,
    rowCount,
    view,
    scroll,
  );

  const dupLabel = rowActions.duplicateLabel ?? "Duplicate row";
  const rmLabel = rowActions.removeLabel ?? "Remove row";

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {slots.map(({ row, left, top, width, height }) => {
        if (!validRect(left, top, width, height)) return null;

        return (
          <div
            key={row}
            className="pointer-events-auto absolute flex items-center justify-center gap-0.5"
            style={{ left, top, width, height }}
          >
            <Button
              type="button"
              variant="ghost"
              size="xs"
              aria-label={dupLabel}
              tooltip={dupLabel}
              icon={<Copy className="size-3.5" />}
              onClick={() => rowActions.onDuplicate(row)}
            />
            <Button
              type="button"
              variant="ghost"
              size="xs"
              aria-label={rmLabel}
              tooltip={rmLabel}
              icon={<Trash2 className="size-3.5" />}
              onClick={() => rowActions.onRemove(row)}
            />
          </div>
        );
      })}
    </div>
  );
}
