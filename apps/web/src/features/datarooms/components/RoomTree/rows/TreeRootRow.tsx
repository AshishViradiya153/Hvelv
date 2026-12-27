"use client";

import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Folder, PanelLeft, Trash2 } from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";
import { cn } from "@hvelv/ui/lib/utils";

import {
  CONTENT_MOVE_ROOT_TARGET,
  ContentMoveTreeDropShell,
} from "@/features/content";

type Props = {
  flags: {
    collapsed: boolean;
    mobile: boolean;
    rootCurrent: boolean;
    sidebarCollapseActive: boolean;
  };
  rootLabel: string;
  trash?: boolean | undefined;
  onSidebarCollapseToggle?: (() => void) | undefined;
  onNavigate: () => void;
};

export function TreeRootRow({
  flags,
  rootLabel,
  trash = false,
  onSidebarCollapseToggle,
  onNavigate,
}: Props) {
  const { t } = useLingui();
  const { collapsed, mobile, rootCurrent, sidebarCollapseActive } = flags;

  useKeyboardShortcut(
    "b",
    () => {
      onSidebarCollapseToggle?.();
    },
    { priority: 1, enabled: Boolean(onSidebarCollapseToggle) },
  );

  const shortcutKbd = (
    <KbdGroup>
      <Kbd>B</Kbd>
    </KbdGroup>
  );

  return (
    <ContentMoveTreeDropShell
      folderTarget={CONTENT_MOVE_ROOT_TARGET}
      role="button"
      tabIndex={0}
      onClick={() => {
        if (collapsed && onSidebarCollapseToggle) {
          onSidebarCollapseToggle();
          return;
        }
        onNavigate();
      }}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") {
          return;
        }
        e.preventDefault();
        if (collapsed && onSidebarCollapseToggle) {
          onSidebarCollapseToggle();
          return;
        }
        onNavigate();
      }}
      className={cn(
        "group flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1 transition-colors",
        "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
        rootCurrent &&
          "bg-sidebar-accent text-sidebar-accent-foreground font-medium",
        collapsed && "size-8 justify-center p-2",
      )}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <div
            className={cn(
              "flex w-full min-w-0 items-center gap-2 overflow-hidden",
              collapsed && "justify-center",
            )}
          >
            {collapsed && onSidebarCollapseToggle ? (
              <PanelLeft
                className={cn(
                  "h-3.5 w-3.5 shrink-0 transition-colors",
                  "text-sidebar-foreground",
                  "group-hover:text-sidebar-accent-foreground",
                )}
              />
            ) : trash ? (
              <Trash2
                className={cn(
                  "h-4 w-4 shrink-0 transition-colors",
                  "text-sidebar-foreground",
                  "group-hover:text-sidebar-accent-foreground",
                  rootCurrent && "text-sidebar-accent-foreground",
                )}
              />
            ) : (
              <Folder
                className={cn(
                  "h-4 w-4 shrink-0 transition-colors",
                  "text-sidebar-foreground",
                  "group-hover:text-sidebar-accent-foreground",
                  rootCurrent && "text-sidebar-accent-foreground",
                )}
              />
            )}
            {!collapsed && (
              <>
                <span
                  className={cn(
                    "min-w-0 flex-1 text-sm transition-colors",
                    "text-sidebar-foreground",
                    "group-hover:text-sidebar-accent-foreground",
                    rootCurrent && "text-sidebar-accent-foreground font-medium",
                  )}
                >
                  <ScrollText>{rootLabel}</ScrollText>
                </span>
                {onSidebarCollapseToggle && (
                  <div className="ml-auto flex items-center">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className={cn(
                        "size-6",
                        sidebarCollapseActive && "bg-sidebar-accent/50",
                      )}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onSidebarCollapseToggle();
                      }}
                      icon={<PanelLeft className="h-3.5 w-3.5" />}
                      aria-label={t`Toggle folder tree`}
                      tooltip={t`Toggle folder tree`}
                      shortcut={shortcutKbd}
                    />
                  </div>
                )}
              </>
            )}
          </div>
        </TooltipTrigger>
        {collapsed && !mobile && (
          <TooltipContent
            side="right"
            align="center"
            shortcut={onSidebarCollapseToggle ? shortcutKbd : undefined}
          >
            {onSidebarCollapseToggle ? t`Expand folder tree` : rootLabel}
          </TooltipContent>
        )}
      </Tooltip>
    </ContentMoveTreeDropShell>
  );
}
