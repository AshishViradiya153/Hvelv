"use client";

import { useState } from "react";
import { skipToken, useQuery } from "@tanstack/react-query";
import type { ZodType } from "zod";

import { planCache } from "@/lib/indexeddb/cache";
import type { CacheFamily } from "@/lib/indexeddb/db";
import { loadForClientCache } from "@/lib/indexeddb/load";
import { fetchWithClientCache } from "@/lib/indexeddb/revalidate";
import { disabledQueryKey, queryPending } from "@/lib/query/options";
import { useCacheHydration } from "@/lib/query/useCacheHydration";

export type CachedAnalytics<T> = {
  data: T | null;
  isPending: boolean;
  error: Error | null;
  updatedAt: number | null;
};

type CachedAnalyticsOptions<T> = {
  url: string | null;
  family: CacheFamily;
  scope: {
    organizationId: string | undefined;
    organizationSlug: string | undefined;
  };
  enabled: boolean;
  queryKeyTag: string;
  /** Wire schema; when set, server answers failing it are rejected. */
  schema?: ZodType<T> | undefined;
};

export function useCachedAnalytics<T>({
  url,
  family,
  scope,
  enabled,
  queryKeyTag,
  schema,
}: CachedAnalyticsOptions<T>): CachedAnalytics<T> {
  // The time of the last server answer, tagged with the request it answered,
  // so a previous request's time is never shown for this one.
  const [fetched, setFetched] = useState<{ url: string; at: number } | null>(
    null,
  );
  const storedAt = useCacheHydration({ url, scope, enabled });

  // eslint-disable-next-line @tanstack/query/exhaustive-deps -- url is org-scoped, encodes scope+family
  const query = useQuery<T>({
    queryKey: url && enabled ? [url] : disabledQueryKey(queryKeyTag),
    queryFn:
      url && enabled
        ? ({ signal }) => {
            const answeredUrl = url;
            const handle = planCache({ url: answeredUrl, scope });
            return fetchWithClientCache<T>({
              handle,
              family,
              signal,
              onSource: (source) => {
                if (source === "server") {
                  setFetched({ url: answeredUrl, at: Date.now() });
                }
              },
              load: (init) => loadForClientCache<T>(answeredUrl, init, schema),
            });
          }
        : skipToken,
  });

  return {
    data: query.data ?? null,
    isPending: queryPending(
      url && enabled ? url : null,
      query.data,
      query.error,
    ),
    error: query.error,
    updatedAt: (fetched?.url === url ? fetched.at : null) ?? storedAt,
  };
}
