"use client";

import { useEffect, useState } from "react";

import { planCache, readCacheEntry } from "./cache";

/** Hydration for a set of scoped keys, e.g. one page of ids per request. */
export function useHydratedCachePages<T>(input: {
  urls: string[];
  organizationId: string | null | undefined;
  requestKey: string;
}): Array<T | undefined> {
  const [hydrated, setHydrated] = useState<{
    requestKey: string;
    pages: Array<T | undefined>;
  } | null>(null);

  const { urls, organizationId, requestKey } = input;

  useEffect(() => {
    if (!organizationId || urls.length === 0) return;

    let cancelled = false;
    void Promise.all(
      urls.map((url) =>
        readCacheEntry<T>(planCache({ url, scope: { organizationId } })),
      ),
    ).then((entries) => {
      if (cancelled || entries.some((entry) => !entry?.isFresh)) return;
      setHydrated({
        requestKey,
        pages: entries.flatMap((entry) => (entry ? [entry.data] : [])),
      });
    });

    return () => {
      cancelled = true;
    };
  }, [urls, organizationId, requestKey]);

  return hydrated?.requestKey === requestKey
    ? hydrated.pages
    : urls.map(() => undefined);
}
