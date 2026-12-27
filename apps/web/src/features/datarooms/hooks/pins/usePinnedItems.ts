"use client";

import { useCallback } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { useLocalStorageQuery } from "@/hooks/query/useLocalStorage";

export interface PinnedEntry {
  id: string;
  name: string;
}

const EMPTY_PINNED_ENTRIES: PinnedEntry[] = [];

export function usePinnedItems(storageKey: string, enabled: boolean) {
  const { t } = useLingui();
  const [storedPins, setStoredPins] = useLocalStorageQuery<PinnedEntry[]>(
    storageKey,
    [],
  );

  const pinnedEntries = enabled ? storedPins : EMPTY_PINNED_ENTRIES;

  const isPinned = useCallback(
    (id: string) => pinnedEntries.some((entry) => entry.id === id),
    [pinnedEntries],
  );

  const togglePin = useCallback(
    (entry: PinnedEntry) => {
      if (!enabled) return;

      if (isPinned(entry.id)) {
        setStoredPins((prev) => prev.filter((p) => p.id !== entry.id));
        toast.success(t`Unpinned from sidebar`);
        return;
      }

      setStoredPins((prev) => {
        if (prev.some((p) => p.id === entry.id)) return prev;
        return [...prev, entry];
      });
      toast.success(t`Pinned to sidebar`);
    },
    [enabled, isPinned, setStoredPins, t],
  );

  const updatePinnedName = useCallback(
    (id: string, name: string) => {
      if (!enabled) return;
      setStoredPins((prev) =>
        prev.map((p) => (p.id === id ? { ...p, name } : p)),
      );
    },
    [enabled, setStoredPins],
  );

  const unpin = useCallback(
    (id: string) => {
      if (!enabled) return;
      setStoredPins((prev) => prev.filter((p) => p.id !== id));
    },
    [enabled, setStoredPins],
  );

  return {
    pinnedEntries,
    hasPinnedEntries: pinnedEntries.length > 0,
    isPinned,
    togglePin,
    updatePinnedName,
    unpin,
  };
}
