"use client";

import type { ReactNode } from "react";

import {
  TabChromeContext,
  TabsActionsContext,
  TabsViewContext,
} from "./tabsContext";
import { useTabsProviderState } from "./useTabsProviderState";

export function TabsProvider({ children }: { children: ReactNode }) {
  const { tabsView, actions, tabChrome } = useTabsProviderState();

  return (
    <TabChromeContext.Provider value={tabChrome}>
      <TabsActionsContext.Provider value={actions}>
        <TabsViewContext.Provider value={tabsView}>
          {children}
        </TabsViewContext.Provider>
      </TabsActionsContext.Provider>
    </TabChromeContext.Provider>
  );
}

export {
  useRenameTabTarget,
  useTabActions,
  useTabActionsOptional,
  useTabChrome,
  useTabsView,
} from "./tabsContext";
