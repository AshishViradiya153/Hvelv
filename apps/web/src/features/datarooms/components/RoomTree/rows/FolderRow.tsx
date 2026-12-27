"use client";

import { useMemo, type ReactNode } from "react";

import { Folder, FolderOpen } from "@hvelv/ui/components/icons";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import { Spinner } from "@hvelv/ui/components/spinner";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";
import { cn } from "@hvelv/ui/lib/utils";

import { ExpandRowCell } from "@/components/common/ExpandRowCell";
import { ContentMoveTreeDropShell } from "@/features/content";
import type { TreeFolder } from "@/features/content/server";
import type { FolderNode } from "@/features/datarooms/shared/utils/dataroomTreeState.ts";

type Props = {
  node: FolderNode;
  flags: {
    expanded: boolean;
    loading: boolean;
    current: boolean;
    collapsed: boolean;
    mobile: boolean;
  };
  depth: number;
  onToggle: () => void;
  onNavigate: () => void;
  renderFolderActions?: ((folder: TreeFolder) => ReactNode) | undefined;
  /** Expand this folder after a valid drag dwell; omitted when the tree is collapsed. */
  onHoverExpand?: (() => void) | undefined;
};

export function FolderRow({
  node,
  flags,
  depth,
  onToggle,
  onNavigate,
  renderFolderActions,
  onHoverExpand,
}: Props) {
  const { expanded, loading, current, collapsed, mobile } = flags;
  // Stable identity: useMoveFolderTarget memoizes on this object, so an
  // inline literal would defeat its cache on every render.
  const folderTarget = useMemo(() => ({ id: node.id }), [node.id]);
  // Only collapsed expandable folders arm the dwell (expandFolder re-checks anyway).
  const canHoverExpand =
    !expanded &&
    !loading &&
    (node.hasChildren || node.isLoaded) &&
    onHoverExpand !== undefined;
  return (
    <ContentMoveTreeDropShell
      folderTarget={folderTarget}
      onHoverExpand={canHoverExpand ? onHoverExpand : undefined}
      className={cn(
        "group relative flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 transition-colors",
        "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
        current &&
          "bg-sidebar-accent text-sidebar-accent-foreground font-medium",
        collapsed && "size-8 justify-center p-2",
      )}
      style={!collapsed ? { paddingLeft: `${depth * 1.5 + 0.5}rem` } : {}}
      aria-busy={loading}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <div
            className={cn(
              "flex min-w-0 flex-1 items-center gap-2",
              collapsed && "size-full justify-center",
            )}
          >
            {!collapsed && (
              <>
                <ExpandRowCell
                  isExpanded={expanded}
                  canExpand={!!(node.hasChildren || node.isLoaded)}
                  className="text-sidebar-foreground hover:bg-sidebar-accent"
                  onToggle={(e) => {
                    e.stopPropagation();
                    onToggle();
                  }}
                />
                {!node.hasChildren && !node.isLoaded && <div className="w-4" />}
              </>
            )}

            <div className="flex h-4 w-4 shrink-0 items-center justify-center">
              {loading ? (
                <Spinner
                  className={cn(
                    "h-3.5 w-3.5 transition-colors",
                    "text-sidebar-foreground",
                    "group-hover:text-sidebar-accent-foreground",
                    current && "text-sidebar-accent-foreground",
                  )}
                />
              ) : expanded ? (
                <FolderOpen
                  className={cn(
                    "h-4 w-4 shrink-0 transition-colors",
                    "text-sidebar-foreground",
                    "group-hover:text-sidebar-accent-foreground",
                    current && "text-sidebar-accent-foreground",
                  )}
                />
              ) : (
                <Folder
                  className={cn(
                    "h-4 w-4 shrink-0 transition-colors",
                    "text-sidebar-foreground",
                    "group-hover:text-sidebar-accent-foreground",
                    current && "text-sidebar-accent-foreground",
                  )}
                />
              )}
            </div>

            {!collapsed && (
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <button
                  type="button"
                  onClick={onNavigate}
                  className={cn(
                    "min-w-0 flex-1 cursor-pointer text-left text-sm transition-colors",
                    "text-sidebar-foreground",
                    "group-hover:text-sidebar-accent-foreground",
                    "hover:text-sidebar-accent-foreground",
                    current && "text-sidebar-accent-foreground font-medium",
                  )}
                >
                  <ScrollText>{node.name}</ScrollText>
                </button>
                {renderFolderActions ? (
                  <div
                    role="presentation"
                    className="relative flex shrink-0"
                    onClick={(event) => event.stopPropagation()}
                  >
                    {renderFolderActions(node)}
                  </div>
                ) : null}
              </div>
            )}
            {collapsed && (
              <button
                type="button"
                onClick={onNavigate}
                className="absolute inset-0 cursor-pointer"
                aria-label={node.name}
              />
            )}
          </div>
        </TooltipTrigger>
        {collapsed && !mobile && (
          <TooltipContent side="right" align="center">
            {node.name}
          </TooltipContent>
        )}
      </Tooltip>
    </ContentMoveTreeDropShell>
  );
}
