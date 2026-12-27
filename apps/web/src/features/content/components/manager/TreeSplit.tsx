"use client";

import type { ReactNode } from "react";

import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@hvelv/ui/components/resizable";

import { getTreeSidebarPanelSizes } from "@/lib/treeSidebar";

type Props = {
  isMobile: boolean;
  collapsed: boolean;
  treeId: string;
  sizes?: { defaultSize: number; minSize: number; maxSize: number } | undefined;
  tree: ReactNode;
  content: ReactNode;
  fillViewport?: boolean | undefined;
};

export function TreeSplit({
  isMobile,
  collapsed,
  treeId,
  sizes = { defaultSize: 20, minSize: 15, maxSize: 35 },
  tree,
  content,
  fillViewport = true,
}: Props) {
  if (isMobile) return content;

  return (
    <ResizablePanelGroup
      key={collapsed ? "collapsed" : "expanded"}
      orientation="horizontal"
      className={
        fillViewport
          ? "h-full min-h-0 w-full"
          : "h-auto min-h-[calc(100svh-14rem)] w-full"
      }
    >
      <ResizablePanel
        id={treeId}
        {...getTreeSidebarPanelSizes({
          isCollapsed: collapsed,
          expanded: sizes,
        })}
        className={
          fillViewport
            ? "flex min-h-0 min-w-0 flex-col"
            : "flex min-w-0 flex-col"
        }
      >
        <div className={fillViewport ? "min-h-0 flex-1" : "w-full"}>{tree}</div>
      </ResizablePanel>
      {!collapsed && <ResizableHandle withHandle className="mx-2" />}
      <ResizablePanel
        defaultSize={collapsed ? 94 : 80}
        className={
          fillViewport
            ? "flex h-full min-h-0 min-w-0 flex-col"
            : "flex min-w-0 flex-col"
        }
      >
        {content}
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}
