"use client";

import { useEffect, useState } from "react";

import { useUiPreferences } from "@/components/providers/UiPreferencesProvider";
import {
  readSidebarBehaviorStore,
  SIDEBAR_BEHAVIOR_EVENT,
  SIDEBAR_BEHAVIOR_KEY,
  sidebarBehaviorFromStore,
  writeSidebarBehaviorStore,
  type SidebarBehavior,
} from "@/lib/sidebarBehavior";
import { persistUiPreferences } from "@/lib/user-preferences/persistUiPreferences";

export function useSidebarBehavior(options?: {
  enabled?: boolean | undefined;
}) {
  const enabled = options?.enabled ?? true;
  const uiPreferences = useUiPreferences();

  const [behavior, setBehavior] = useState<SidebarBehavior>(() =>
    enabled ? uiPreferences.sidebarBehavior : "expanded",
  );

  useEffect(() => {
    if (!enabled) return;

    const stored = readSidebarBehaviorStore();
    if (stored === null) {
      writeSidebarBehaviorStore(uiPreferences.sidebarBehavior);
      queueMicrotask(() => setBehavior(uiPreferences.sidebarBehavior));
    } else {
      queueMicrotask(() => setBehavior(stored));
      if (stored !== uiPreferences.sidebarBehavior) {
        queueMicrotask(() => persistUiPreferences({ sidebarBehavior: stored }));
      }
    }

    const syncBehavior = () => {
      const current = sidebarBehaviorFromStore();
      setBehavior((prev) => (prev !== current ? current : prev));
    };

    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === SIDEBAR_BEHAVIOR_KEY) {
        syncBehavior();
      }
    };

    window.addEventListener("storage", handleStorageChange);
    window.addEventListener(SIDEBAR_BEHAVIOR_EVENT, syncBehavior);

    return () => {
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener(SIDEBAR_BEHAVIOR_EVENT, syncBehavior);
    };
  }, [enabled, uiPreferences.sidebarBehavior]);

  return behavior;
}
