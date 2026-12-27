"use client";

import { useState } from "react";
import {
  queryOptions,
  skipToken,
  type QueryFunctionContext,
} from "@tanstack/react-query";
import { useDebounce } from "use-debounce";
import { z } from "zod";

/** `{ count }` payload shared by count endpoints. */
export const countResponseSchema = z.object({
  count: z.number(),
});

/** v1 count endpoints return `{ data: { count } }`; unwrap for callers. */
export const countEnvelopeSchema = z
  .object({ data: countResponseSchema })
  .transform((value) => value.data);

const DISABLED = "disabled-query";

export type DisabledQueryKey = readonly [typeof DISABLED, scope: string];

export function disabledQueryKey(scope: string): DisabledQueryKey {
  return [DISABLED, scope] as const;
}

/** Pass the signal so a superseded query stops spending a connection. */
export function apiQueryOptions<TData>(
  key: string | null,
  scope: string,
  load: (url: string, init?: RequestInit) => Promise<TData>,
) {
  return queryOptions({
    queryKey: key ? ([key] as const) : disabledQueryKey(scope),
    queryFn: key
      ? ({ signal }: QueryFunctionContext) => load(key, { signal })
      : skipToken,
  });
}

export function queryPending(
  key: string | null,
  data: unknown,
  error: unknown,
): boolean {
  return Boolean(key) && data === undefined && !error;
}

export function isFirstPageLoading(
  isPending: boolean,
  rows: readonly unknown[],
  ready = true,
): boolean {
  return !ready || (isPending && rows.length === 0);
}

const OPTION_SEARCH_DEBOUNCE_MS = 250;

export function useOptionSearch() {
  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(
    search.trim(),
    OPTION_SEARCH_DEBOUNCE_MS,
  );
  return { search, setSearch, debouncedSearch };
}
