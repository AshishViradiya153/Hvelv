"use client";

import * as React from "react";

export interface ViewerRootTabs {
  downloadsActive: boolean;
  downloadsActiveCount: number;
  onContentClick: () => void;
  onDownloadsClick: () => void;
  showDownloads: boolean;
  showUploads: boolean;
  uploadsActive: boolean;
  onUploadsClick?: (() => void) | undefined;
  showTasks: boolean;
  tasksActive: boolean;
  onTasksClick?: (() => void) | undefined;
}

const ViewerRootTabsContext = React.createContext<ViewerRootTabs | null>(null);

export function ViewerRootTabsProvider({
  value,
  children,
}: {
  value: ViewerRootTabs;
  children: React.ReactNode;
}) {
  return (
    <ViewerRootTabsContext.Provider value={value}>
      {children}
    </ViewerRootTabsContext.Provider>
  );
}

export function useViewerRootTabs(): ViewerRootTabs {
  const ctx = React.useContext(ViewerRootTabsContext);
  if (!ctx) {
    throw new Error(
      "useViewerRootTabs must be used within <ViewerRootTabsProvider>",
    );
  }
  return ctx;
}
