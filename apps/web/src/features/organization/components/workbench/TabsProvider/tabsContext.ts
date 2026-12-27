"use client";

import { createContext, useContext } from "react";

import type { OpenTabRequest, Tab, TabTarget } from "../../../shell/types";

export interface TabsView {
  pinned: Tab[];
  previews: Tab[];
  /** Visual order: pinned block, then MRU previews. */
  tabs: Tab[];
  activeHref: string | null;
}

interface TabsActions {
  openTab: (request: OpenTabRequest) => void;
  closeTab: (href: string) => void;
  /** Toggle pin state. Unpinning keeps the tab open as the newest preview. */
  togglePin: (href: string) => void;
  activateTab: (href: string) => void;
  reorderPinned: (from: number, to: number) => void;
  reorderPreviews: (from: number, to: number) => void;
  /** Optimistic local rename so the tab bar updates without waiting for page mount. */
  renameTarget: (target: TabTarget, name: string, icon?: string) => void;
  closeTabsForTrashedItems: (input: {
    documentIds?: string[] | undefined;
    folderIds?: string[] | undefined;
  }) => void;
}

interface TabChrome {
  tabBarVisible: boolean;
  toggleTabBarVisible: () => void;
}

const TabsViewContext = createContext<TabsView | null>(null);
const TabsActionsContext = createContext<TabsActions | null>(null);
const TabChromeContext = createContext<TabChrome | null>(null);

export { TabsViewContext, TabsActionsContext, TabChromeContext };
export type { TabsActions, TabChrome };

export function useTabsView(): TabsView {
  const ctx = useContext(TabsViewContext);
  if (!ctx) throw new Error("useTabsView must be used within TabsProvider");
  return ctx;
}

export function useTabActions(): TabsActions {
  const ctx = useContext(TabsActionsContext);
  if (!ctx) throw new Error("useTabActions must be used within TabsProvider");
  return ctx;
}

/** For components that may render outside TabsProvider (e.g. viewer tree). */
export function useTabActionsOptional(): TabsActions | null {
  return useContext(TabsActionsContext);
}

/** Optional because some callers render outside the workbench shell. */
export function useRenameTabTarget():
  ((target: TabTarget, name: string, icon?: string) => void) | undefined {
  return useContext(TabsActionsContext)?.renameTarget;
}

export function useTabChrome(): TabChrome {
  const ctx = useContext(TabChromeContext);
  if (!ctx) throw new Error("useTabChrome must be used within TabsProvider");
  return ctx;
}
