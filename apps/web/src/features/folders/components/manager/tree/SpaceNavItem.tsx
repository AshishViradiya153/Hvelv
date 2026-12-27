"use client";

import type { MouseEventHandler, ReactNode } from "react";

import { useMoveFolderDrop } from "@hvelv/ui/components/dataTable/contentMoveRow";
import type { LucideIcon } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import { ScopeNavItem } from "@/components/common/ScopeNavItem";
import { CONTENT_MOVE_ROOT_TARGET } from "@/features/content";

import type { MoveSpace } from "../hooks/useMoveAcrossSpaces";
import { useMoveToSpaceTarget } from "../move/Scope";

/** Space switch as a drop target to the other space's root; `locked` keeps it registered so drops read invalid. */
export function SpaceNavItem({
  destSpace,
  locked = false,
  href,
  label,
  icon,
  active,
  collapsed,
  badge,
  trailing,
  onClick,
}: {
  destSpace: MoveSpace;
  locked?: boolean | undefined;
  href: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
  collapsed?: boolean | undefined;
  badge?: number | undefined;
  trailing?: ReactNode | undefined;
  onClick?: MouseEventHandler<HTMLAnchorElement> | undefined;
}) {
  const { enabled, canDrop, onDrop } = useMoveToSpaceTarget(destSpace);

  const { dropRef, dropHighlight, dropHighlightClassName, dropTitle } =
    useMoveFolderDrop({
      // Presence token only; dest space comes from useMoveToSpaceTarget.
      folderTarget: CONTENT_MOVE_ROOT_TARGET,
      enabled,
      canDrop: locked ? () => false : canDrop,
      onDrop,
      highlightVariant: "tree",
    });

  return (
    <div
      ref={dropRef}
      title={dropTitle}
      data-drop-highlight={dropHighlight !== "none" ? dropHighlight : undefined}
      className={cn("transition-colors duration-150", dropHighlightClassName)}
    >
      <ScopeNavItem
        href={href}
        label={label}
        icon={icon}
        active={active}
        collapsed={collapsed}
        badge={badge}
        trailing={trailing}
        onClick={onClick}
      />
    </div>
  );
}
