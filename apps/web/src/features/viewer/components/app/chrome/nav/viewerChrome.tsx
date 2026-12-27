"use client";

import * as React from "react";

import { cn } from "@hvelv/ui/lib/utils";

import type { ViewerNavbarAction } from "@/features/viewer/components/app/chrome/nav/ViewNavbar";

export type ViewerChromeSlot = {
  actions?: ViewerNavbarAction[] | undefined;
  badge?: React.ReactNode | undefined;
  mobileMenuButton?:
    | {
        onClick: () => void;
        label?: string | undefined;
      }
    | undefined;
};

type ViewerChromeApi = {
  setSlot: (slot: ViewerChromeSlot | null) => void;
};

type ChromeStore = {
  getSlot: () => ViewerChromeSlot | null;
  setSlot: (slot: ViewerChromeSlot | null) => void;
  subscribe: (listener: () => void) => () => void;
};

const ViewerChromeContext = React.createContext<ViewerChromeApi | null>(null);

function createChromeStore(): ChromeStore {
  let slot: ViewerChromeSlot | null = null;
  const listeners = new Set<() => void>();
  return {
    getSlot: () => slot,
    setSlot: (next) => {
      slot = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

function HostHeader({
  store,
  renderHeader,
}: {
  store: ChromeStore;
  renderHeader: (slot: ViewerChromeSlot | null) => React.ReactNode;
}) {
  const slot = React.useSyncExternalStore(
    store.subscribe,
    store.getSlot,
    store.getSlot,
  );
  return <>{renderHeader(slot)}</>;
}

export function ViewerChromeHost({
  children,
  renderHeader,
  className,
  style,
}: {
  children: React.ReactNode;
  renderHeader: (slot: ViewerChromeSlot | null) => React.ReactNode;
  className?: string | undefined;
  style?: React.CSSProperties | undefined;
}) {
  const [store] = React.useState(createChromeStore);

  const api = React.useMemo<ViewerChromeApi>(
    () => ({ setSlot: store.setSlot }),
    [store],
  );

  return (
    <ViewerChromeContext.Provider value={api}>
      <div
        className={cn("flex h-full min-h-0 flex-col", className)}
        style={style}
      >
        <HostHeader store={store} renderHeader={renderHeader} />
        {children}
      </div>
    </ViewerChromeContext.Provider>
  );
}

export function useViewerChrome(): ViewerChromeApi | null {
  return React.useContext(ViewerChromeContext);
}
