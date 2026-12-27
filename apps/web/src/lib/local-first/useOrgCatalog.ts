"use client";

import { useCallback, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { apiQueryOptions, queryPending } from "@/lib/query/options";
import type { OrgScope } from "@/lib/query/orgScope";
import { keepPreviousData } from "@/lib/query/placeholder";

import type { OrgCatalogListBase, OrgCatalogStore } from "./OrgCatalogStore";

type OrgCatalogOptions = OrgScope & {
  enabled?: boolean | undefined;
};

function resolveOrgCatalogKey(
  store: { resolveKey(slug: string, id?: string): string },
  input: OrgCatalogOptions,
): string | null {
  const active = Boolean(
    input.enabled && (input.organizationSlug || input.organizationId),
  );
  if (!active) return null;
  return store.resolveKey(input.organizationSlug, input.organizationId);
}

/** Query cache + IDB hydrate + shared cross-tab sync. */
export function useOrgCatalog<
  TList extends OrgCatalogListBase,
  TMessage extends { orgSlug: string },
  TPayload,
>(
  store: OrgCatalogStore<TList, TMessage, TPayload>,
  { organizationSlug, organizationId, enabled = true }: OrgCatalogOptions,
) {
  const key = resolveOrgCatalogKey(store, {
    organizationSlug,
    organizationId,
    enabled,
  });
  const active = key !== null;
  const [hydrated, setHydrated] = useState<{ key: string; list: TList } | null>(
    null,
  );

  useEffect(() => {
    if (organizationSlug && organizationId) {
      store.rememberOrganizationId(organizationSlug, organizationId);
    }
  }, [organizationSlug, organizationId, store]);

  const loadCatalog = useCallback(
    (url: string, init?: RequestInit) =>
      store.fetchConditional(
        url,
        organizationSlug,
        organizationId,
        init?.signal,
      ),
    [organizationSlug, organizationId, store],
  );

  const { data, isFetching, error, refetch } = useQuery({
    ...apiQueryOptions<TList>(
      key,
      `lib/local-first/useOrgCatalog:${store.name}`,
      loadCatalog,
    ),
    // TanStack's NonFunctionGuard cannot see through the unresolved generic,
    // so the helper's TList return is not provably non-callable here.
    placeholderData: keepPreviousData<TList>(key) as never,
  });

  useEffect(() => {
    if (!key) return;

    let cancelled = false;
    void store.getCached(organizationSlug, organizationId).then((cached) => {
      if (cancelled || !cached) return;
      setHydrated({ key, list: cached });
    });

    return () => {
      cancelled = true;
    };
  }, [key, organizationSlug, organizationId, store]);

  useEffect(() => {
    if (!active) return;
    return store.retainRemoteSync();
  }, [store, active]);

  // The IDB payload fills the gap until the server answers. It stays out of
  // the query cache, so it can never be read back as a server response.
  const hydratedList = hydrated?.key === key ? hydrated.list : undefined;

  return {
    data: data ?? hydratedList,
    isPending: queryPending(key, data ?? hydratedList, error),
    isFetching,
    error,
    refetch,
  };
}
