"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

import {
  planCache,
  readCacheEntry,
  type CacheScope,
} from "@/lib/indexeddb/cache";

/** Paints the cached answer before the request; the server always replaces it (warm start only). */
export function useCacheHydration(options: {
  url: string | null;
  scope: CacheScope;
  enabled: boolean;
  rolling?: Record<string, string> | undefined;
}): number | null {
  const queryClient = useQueryClient();
  const [hydrated, setHydrated] = useState<{
    url: string;
    storedAt: number;
  } | null>(null);
  const { url, scope, enabled, rolling } = options;

  useEffect(() => {
    if (!enabled || !url) return;

    let cancelled = false;
    const wasCancelled = (): boolean => cancelled;
    void (async () => {
      const cached = await readCacheEntry(planCache({ url, scope, rolling }));
      if (wasCancelled() || !cached) return;
      if (!cached.isFresh) return;
      queryClient.setQueryData(
        [url],
        (previous: unknown) =>
          previous === undefined ? cached.data : previous,
        { updatedAt: cached.storedAt },
      );
      setHydrated({ url, storedAt: cached.storedAt });
    })();

    return () => {
      cancelled = true;
    };
  }, [enabled, url, scope, rolling, queryClient]);

  return hydrated?.url === url ? hydrated.storedAt : null;
}
