"use client";

import * as React from "react";
import type { DataEditorRef, Rectangle } from "@glideapps/glide-data-grid";

interface EditCell {
  col: number;
  row: number;
}

interface Layout {
  left: number;
  top: number;
  width: number;
  height: number;
}

function validLayout(layout: Layout) {
  return (
    Number.isFinite(layout.left) &&
    Number.isFinite(layout.top) &&
    Number.isFinite(layout.width) &&
    Number.isFinite(layout.height) &&
    layout.width > 0 &&
    layout.height > 0
  );
}

function cellRect(
  gridRef: React.RefObject<DataEditorRef | null>,
  shellRef: React.RefObject<HTMLElement | null>,
  cell: EditCell,
): Layout | null {
  const grid = gridRef.current;
  const shell = shellRef.current;
  if (!grid || !shell) return null;

  const bounds = grid.getBounds(cell.col, cell.row);
  if (!bounds) return null;

  const shellBox = shell.getBoundingClientRect();
  const layout = {
    left: bounds.x - shellBox.x,
    top: bounds.y - shellBox.y,
    width: bounds.width,
    height: bounds.height,
  };

  if (layout.top + layout.height < 0 || layout.top > shellBox.height) {
    return null;
  }

  return validLayout(layout) ? layout : null;
}

function useEditRect(
  gridRef: React.RefObject<DataEditorRef | null>,
  shellRef: React.RefObject<HTMLElement | null>,
  cell: EditCell | null,
  view: Rectangle,
  scroll: { tx: number; ty: number },
) {
  const [layout, setLayout] = React.useState<Layout | null>(null);

  React.useLayoutEffect(() => {
    if (!cell) return;

    let frame = 0;
    let cancelled = false;

    const sync = () => {
      if (cancelled) return;
      const next = cellRect(gridRef, shellRef, cell);
      setLayout((cur) => {
        if (!next) return cur;
        if (
          cur &&
          cur.left === next.left &&
          cur.top === next.top &&
          cur.width === next.width &&
          cur.height === next.height
        ) {
          return cur;
        }
        return next;
      });
      frame = requestAnimationFrame(sync);
    };

    frame = requestAnimationFrame(sync);

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [cell, gridRef, scroll, shellRef, view]);

  if (!cell) return null;
  return layout;
}

interface EditLook {
  backgroundColor: string;
  accentColor: string;
  paddingX: number;
  fontSize: string;
  fontFamily: string;
}

interface EditInputProps {
  readonly layout: Layout;
  readonly value: string;
  readonly look: EditLook;
  readonly onCommit: (value: string, refocus?: boolean) => void;
  readonly onCancel: (refocus?: boolean) => void;
}

function EditInput({
  layout,
  value,
  look,
  onCommit,
  onCancel,
}: EditInputProps) {
  const [draft, setDraft] = React.useState(value);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const doneRef = React.useRef<"commit" | "cancel" | null>(null);

  React.useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.focus();
    input.select();
  }, []);

  return (
    <div
      className="pointer-events-auto absolute z-20 box-border overflow-hidden rounded-none"
      style={{
        left: layout.left,
        top: layout.top,
        width: layout.width,
        height: layout.height,
        backgroundColor: look.backgroundColor,
        boxShadow: `0 0 0 2px ${look.accentColor}`,
      }}
    >
      <input
        ref={inputRef}
        type="text"
        value={draft}
        aria-label="Edit cell"
        className="text-foreground size-full border-0 bg-transparent p-0 outline-none"
        style={{
          paddingLeft: look.paddingX,
          paddingRight: look.paddingX,
          fontSize: look.fontSize,
          fontFamily: look.fontFamily,
        }}
        onChange={(event) => setDraft(event.target.value)}
        onMouseDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            if (doneRef.current === null) {
              doneRef.current = "commit";
              onCommit(draft, true);
            }
            return;
          }
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            if (doneRef.current === null) {
              doneRef.current = "cancel";
              onCancel(true);
            }
          }
        }}
        onBlur={() => {
          if (doneRef.current !== null) return;
          doneRef.current = "commit";
          onCommit(draft, false);
        }}
      />
    </div>
  );
}

interface TextEditLayerProps {
  readonly gridRef: React.RefObject<DataEditorRef | null>;
  readonly shellRef: React.RefObject<HTMLElement | null>;
  readonly cell: EditCell | null;
  readonly view: Rectangle;
  readonly scroll: { tx: number; ty: number };
  readonly value: string;
  readonly look: EditLook;
  readonly onCommit: (value: string, refocus?: boolean) => void;
  readonly onCancel: (refocus?: boolean) => void;
}

export function TextEditLayer({
  gridRef,
  shellRef,
  cell,
  view,
  scroll,
  value,
  look,
  onCommit,
  onCancel,
}: TextEditLayerProps) {
  const layout = useEditRect(gridRef, shellRef, cell, view, scroll);

  if (!cell || !layout) return null;

  return (
    <EditInput
      key={`${cell.col}:${cell.row}`}
      layout={layout}
      value={value}
      look={look}
      onCommit={onCommit}
      onCancel={onCancel}
    />
  );
}
