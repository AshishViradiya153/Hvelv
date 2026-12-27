"use client";

import type { ComponentPropsWithoutRef, ReactNode } from "react";

import { type MoveFolderTarget } from "@hvelv/ui/components/dataTable/contentMoveDnd";
import { useMoveFolderDrop } from "@hvelv/ui/components/dataTable/contentMoveRow";
import { cn } from "@hvelv/ui/lib/utils";

import { useMoveFolderTarget } from "@/features/folders";

interface ContentMoveTreeShellProps extends ComponentPropsWithoutRef<"div"> {
  folderTarget: MoveFolderTarget;
  children: ReactNode;
  /** Auto-expand this folder after a valid drag dwell (tree folders only). */
  onHoverExpand?: (() => void) | undefined;
}

// Note: intentionally not memoized - `children` is a fresh element every
// render, so memo() would never hit and only mislead readers.
export function ContentMoveTreeDropShell({
  folderTarget,
  className,
  style,
  title,
  children,
  onHoverExpand,
  ...props
}: ContentMoveTreeShellProps) {
  const { enabled, canDrop, onDrop } = useMoveFolderTarget(folderTarget);

  const { dropRef, dropHighlight, dropHighlightClassName, dropTitle } =
    useMoveFolderDrop({
      folderTarget,
      enabled,
      canDrop,
      onDrop,
      highlightVariant: "tree",
      onHoverExpand,
    });

  return (
    <div
      ref={dropRef}
      className={cn(
        "transition-colors duration-150",
        className,
        dropHighlightClassName,
      )}
      style={style}
      title={dropTitle ?? title}
      data-drop-highlight={dropHighlight !== "none" ? dropHighlight : undefined}
      {...props}
    >
      {children}
    </div>
  );
}
