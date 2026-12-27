"use client";

import { useSyncExternalStore } from "react";
import { Trans } from "@lingui/react/macro";
import { onlineManager } from "@tanstack/react-query";

import { WifiOff } from "@hvelv/ui/components/icons";

function subscribeOnline(onStoreChange: () => void): () => void {
  return onlineManager.subscribe(onStoreChange);
}

function getOnlineSnapshot(): boolean {
  return onlineManager.isOnline();
}

function getOnlineServerSnapshot(): boolean {
  return true;
}

export function NetworkStatus() {
  const isOnline = useSyncExternalStore(
    subscribeOnline,
    getOnlineSnapshot,
    getOnlineServerSnapshot,
  );

  if (isOnline) return null;

  return (
    <div className="bg-warning text-warning-foreground fixed top-0 right-0 left-0 z-50 p-2 text-center text-sm">
      <div className="flex items-center justify-center gap-2">
        <WifiOff className="h-4 w-4" />
        <span>
          <Trans>You&apos;re offline...</Trans>
        </span>
      </div>
    </div>
  );
}
