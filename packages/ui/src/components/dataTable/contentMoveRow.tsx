"use client";

import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type Ref,
  type RefObject,
} from "react";
import {
  draggable,
  dropTargetForElements,
} from "@atlaskit/pragmatic-drag-and-drop/element/adapter";
import { setCustomNativeDragPreview } from "@atlaskit/pragmatic-drag-and-drop/element/set-custom-native-drag-preview";
import type { RowData } from "@tanstack/react-table";

import { cn } from "@hvelv/ui/lib/utils";
import type { Row } from "@hvelv/ui/types/dataTable";

import { useComposedRefs } from "../../lib/composeRefs";
import {
  getDropHighlightClassName,
  type DropHighlight,
} from "../../lib/dropHighlight";
import { TableRow } from "../table";
import {
  combinedMovePayload,
  isMoveDragPayload,
  isMoveEntryInDrag,
  subscribeMoveDrag,
  type MoveDragPayload,
  type MoveEntry,
  type MoveFolderTarget,
} from "./contentMoveDnd";

/** Dwell before a hovered collapsed folder auto-expands during a move drag. */
const HOVER_EXPAND_DELAY_MS = 600;

export function useMoveFolderDrop({
  elementRef,
  folderTarget,
  enabled = false,
  canDrop,
  onDrop,
  highlightVariant = "tree",
  onHoverExpand,
  hoverExpandDelayMs = HOVER_EXPAND_DELAY_MS,
}: {
  elementRef?: RefObject<HTMLElement | null> | undefined;
  folderTarget?: MoveFolderTarget | undefined;
  enabled?: boolean | undefined;
  canDrop?:
    | ((payload: MoveDragPayload, target: MoveFolderTarget) => boolean)
    | undefined;
  onDrop?: ((payload: MoveDragPayload) => void) | undefined;
  highlightVariant?: "table" | "tree" | undefined;
  /** Fires after a valid hover dwell; must be idempotent (folder may already be expanded by fire time). */
  onHoverExpand?: (() => void) | undefined;
  hoverExpandDelayMs?: number | undefined;
}) {
  const [dropHighlight, setDropHighlight] = useState<DropHighlight>("none");

  const canDropRef = useRef(canDrop);
  const onDropRef = useRef(onDrop);
  const folderTargetRef = useRef(folderTarget);
  const onHoverExpandRef = useRef(onHoverExpand);
  const hoverExpandDelayRef = useRef(hoverExpandDelayMs);
  const cleanupRef = useRef<(() => void) | null>(null);
  const mountedElementRef = useRef<HTMLElement | null>(null);
  const hoverExpandTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  useLayoutEffect(() => {
    canDropRef.current = canDrop;
    onDropRef.current = onDrop;
    folderTargetRef.current = folderTarget;
    onHoverExpandRef.current = onHoverExpand;
    hoverExpandDelayRef.current = hoverExpandDelayMs;
  });

  const clearHoverExpandTimer = useCallback(() => {
    if (hoverExpandTimerRef.current !== null) {
      clearTimeout(hoverExpandTimerRef.current);
      hoverExpandTimerRef.current = null;
    }
  }, []);

  const detachDropTarget = useCallback(() => {
    clearHoverExpandTimer();
    cleanupRef.current?.();
    cleanupRef.current = null;
  }, [clearHoverExpandTimer]);

  const attachDropTarget = useCallback(
    (element: HTMLElement | null) => {
      detachDropTarget();
      mountedElementRef.current = element;

      if (!element || !enabled || !folderTargetRef.current) return;

      cleanupRef.current = dropTargetForElements({
        element,
        getDropEffect: () => "move",
        canDrop: ({ source }) => {
          const target = folderTargetRef.current;
          const data = source.data;
          if (!target || !isMoveDragPayload(data)) return false;
          if (!onDropRef.current) return false;
          return canDropRef.current?.(data, target) ?? true;
        },
        onDragEnter: ({ source }) => {
          const target = folderTargetRef.current;
          const data = source.data;
          if (!target || !isMoveDragPayload(data)) return;
          const isValid = canDropRef.current?.(data, target) ?? true;
          setDropHighlight(isValid ? "valid" : "invalid");
          if (!isValid || !onHoverExpandRef.current) return;
          clearHoverExpandTimer();
          const enteredTargetId = target.id;
          hoverExpandTimerRef.current = setTimeout(() => {
            hoverExpandTimerRef.current = null;
            const expand = onHoverExpandRef.current;
            const currentTarget = folderTargetRef.current;
            if (!expand || !currentTarget) return;
            if (currentTarget.id !== enteredTargetId) return;
            if (!(canDropRef.current?.(data, currentTarget) ?? true)) return;
            expand();
          }, hoverExpandDelayRef.current);
        },
        onDragLeave: () => {
          clearHoverExpandTimer();
          setDropHighlight("none");
        },
        onDrop: ({ source }) => {
          clearHoverExpandTimer();
          setDropHighlight("none");
          const target = folderTargetRef.current;
          const data = source.data;
          if (!target || !isMoveDragPayload(data)) return;
          if (!(canDropRef.current?.(data, target) ?? true)) return;
          onDropRef.current?.(data);
        },
      });
    },
    [clearHoverExpandTimer, detachDropTarget, enabled],
  );

  useLayoutEffect(() => {
    attachDropTarget(elementRef?.current ?? mountedElementRef.current);

    return () => {
      detachDropTarget();
      setDropHighlight("none");
    };
  }, [attachDropTarget, detachDropTarget, elementRef]);

  const setDropRef = useCallback(
    (node: HTMLElement | null) => {
      attachDropTarget(node);
    },
    [attachDropTarget],
  );

  return {
    dropRef: elementRef ? undefined : setDropRef,
    dropHighlight,
    dropHighlightClassName: getDropHighlightClassName(
      dropHighlight,
      highlightVariant,
    ),
    dropTitle:
      dropHighlight === "valid"
        ? "Move here"
        : dropHighlight === "invalid"
          ? "Cannot move here"
          : undefined,
  };
}

type TableContentMoveRowProps<TData extends RowData> = {
  row: Row<TData>;
  children: React.ReactNode;
  dragEnabled?: boolean | undefined;
  getItem?: ((original: TData) => MoveEntry) | undefined;
  folderTarget?: MoveFolderTarget | undefined;
  onDrop?: ((payload: MoveDragPayload) => void) | undefined;
  canDrop?:
    | ((payload: MoveDragPayload, target: MoveFolderTarget) => boolean)
    | undefined;
  /** React 19 ref - composed with the internal move/drop ref. */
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

export function TableContentMoveRow<TData extends RowData>({
  row,
  children,
  dragEnabled = false,
  getItem,
  folderTarget,
  onDrop,
  canDrop,
  ref,
  className,
  ...rowProps
}: TableContentMoveRowProps<TData>) {
  const rowRef = useRef<HTMLTableRowElement>(null);
  const composedRowRef = useComposedRefs(rowRef, ref);
  const rowRefForDrag = useRef(row);
  const getItemRef = useRef(getItem);

  const isSelected = row.getIsSelected();
  const itemId = getItem?.(row.original).id;
  const rowId = row.id;

  const isInActiveDrag = useSyncExternalStore(
    subscribeMoveDrag,
    () => isMoveEntryInDrag(itemId),
    () => false,
  );

  const {
    dropHighlight,
    dropHighlightClassName,
    dropTitle: dropTargetTitle,
  } = useMoveFolderDrop({
    elementRef: rowRef,
    folderTarget,
    enabled: Boolean(folderTarget && onDrop),
    canDrop,
    onDrop,
    highlightVariant: "table",
  });

  useLayoutEffect(() => {
    rowRefForDrag.current = row;
    getItemRef.current = getItem;
  });

  // Idle rows are not `draggable` (no hover drag cursor). We arm pragmatic
  // DnD only on pointerdown; press+move then starts a real move drag.
  useLayoutEffect(() => {
    const element = rowRef.current;
    if (!element || !dragEnabled) return;

    let unregister: (() => void) | null = null;
    let dragActive = false;

    const isInteractiveTarget = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      return !!el?.closest(
        'button, a, input, textarea, select, [role="checkbox"], [data-no-drag="true"]',
      );
    };

    const cancelArm = () => {
      unregister?.();
      unregister = null;
      dragActive = false;
    };

    const arm = () => {
      if (unregister) return;
      unregister = draggable({
        element,
        canDrag: ({ input }) => {
          const elAtPoint = document.elementFromPoint(
            input.clientX,
            input.clientY,
          ) as HTMLElement | null;
          if (isInteractiveTarget(elAtPoint)) return false;
          return (
            combinedMovePayload(rowRefForDrag.current, getItemRef.current) !==
            null
          );
        },
        getInitialData: () => {
          const payload = combinedMovePayload(
            rowRefForDrag.current,
            getItemRef.current,
          );
          if (!payload) {
            return { type: "content-move-blocked" };
          }
          return { ...payload };
        },
        onGenerateDragPreview: ({ nativeSetDragImage, source }) => {
          const data = source.data;
          if (!isMoveDragPayload(data)) return;
          setCustomNativeDragPreview({
            nativeSetDragImage,
            render: ({ container }) => {
              renderMovePreview(container, data);
            },
          });
        },
        onDragStart: () => {
          dragActive = true;
        },
        onDrop: () => {
          cancelArm();
        },
      });
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      if (isInteractiveTarget(event.target)) return;
      arm();
    };

    const onPointerUp = () => {
      // Click, not a drag: disarm in rAF so the drag flag has settled.
      requestAnimationFrame(() => {
        if (!dragActive) cancelArm();
      });
    };

    element.addEventListener("pointerdown", onPointerDown);
    element.addEventListener("pointerup", onPointerUp);
    element.addEventListener("pointercancel", onPointerUp);

    return () => {
      element.removeEventListener("pointerdown", onPointerDown);
      element.removeEventListener("pointerup", onPointerUp);
      element.removeEventListener("pointercancel", onPointerUp);
      cancelArm();
    };
  }, [dragEnabled, rowId]);

  return (
    <TableRow
      ref={composedRowRef}
      {...rowProps}
      data-state={isSelected ? "selected" : undefined}
      data-drop-highlight={dropHighlight !== "none" ? dropHighlight : undefined}
      title={dropTargetTitle}
      className={cn(
        "group relative transition-[background-color,box-shadow,opacity] duration-150",
        !isInActiveDrag && "hover:bg-muted/50",
        isInActiveDrag && "opacity-40",
        dropHighlightClassName,
        className,
      )}
    >
      {children}
    </TableRow>
  );
}

const FOLDER_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>`;

const DOCUMENT_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/></svg>`;

const STACK_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 16v1a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2"/><path d="M16 6h2a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-2"/><rect width="8" height="5" x="8" y="6" rx="1"/></svg>`;

function renderMovePreview(container: HTMLElement, payload: MoveDragPayload) {
  const count = payload.items.length;
  const folderCount = payload.items.filter(
    (item) => item.itemType === "folder",
  ).length;

  const label = payload.items[0]?.name ?? "Item";
  const isMulti = count > 1;
  const isMixed = folderCount > 0 && folderCount < count;

  container.replaceChildren();
  container.style.cssText =
    "padding:0;background:transparent;border:none;box-shadow:none;";

  const card = document.createElement("div");
  card.style.cssText = [
    "position:relative",
    "display:inline-flex",
    "align-items:center",
    "gap:6px",
    "max-width:200px",
    "border-radius:6px",
    "border:1px solid var(--border)",
    "background:var(--background)",
    "color:var(--foreground)",
    "padding:3px 8px",
    "box-shadow:0 6px 16px rgba(0,0,0,0.12)",
  ].join(";");

  const iconSvg = isMixed
    ? STACK_ICON_SVG
    : folderCount > 0
      ? FOLDER_ICON_SVG
      : DOCUMENT_ICON_SVG;

  card.innerHTML = iconSvg;

  const title = document.createElement("span");
  title.style.cssText = [
    "overflow:hidden",
    "text-overflow:ellipsis",
    "white-space:nowrap",
    "font-size:13px",
    "font-weight:500",
    "line-height:1.2",
    "color:var(--foreground)",
  ].join(";");
  title.textContent = label;
  card.appendChild(title);

  if (isMulti) {
    const badge = document.createElement("span");
    badge.style.cssText = [
      "margin-left:2px",
      "flex-shrink:0",
      "border-radius:9999px",
      "background:var(--primary)",
      "color:var(--primary-foreground)",
      "padding:0 5px",
      "font-size:11px",
      "font-weight:600",
      "line-height:18px",
    ].join(";");
    badge.textContent = String(count);
    card.appendChild(badge);
  }

  container.appendChild(card);
}
