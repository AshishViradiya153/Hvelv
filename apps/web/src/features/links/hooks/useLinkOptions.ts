"use client";

import { useCallback, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";

import { OPTION_SEARCH_LIMIT } from "@hvelv/shared/lib/listParams";
import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import {
  linksResponseSchema,
  reviveLinkDates,
  type Link,
  type WireLinks,
} from "@/features/links/hooks/useLinks";
import {
  LINK_EXPIRATION_FILTER,
  LINK_FACET_KEYS,
  LINK_STATUS_FILTER,
} from "@/lib/constants/linkFilters";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions, useOptionSearch } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import { keepPreviousData } from "@/lib/query/placeholder";

const EMPTY_LINK_OPTIONS: Link[] = [];

interface LinkOptionsInput {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  dataRoomId?: string | undefined;
  enabled?: boolean | undefined;
}

/** Shareable links only: active and not expired, filtered by the server. */
function linkOptionsUrl(search: string, dataRoomId: string | undefined) {
  const params = new URLSearchParams({
    page: "1",
    perPage: String(OPTION_SEARCH_LIMIT),
    isArchived: "false",
    sort: JSON.stringify([{ id: "updatedAt", desc: true }]),
  });
  params.append(LINK_FACET_KEYS.status, LINK_STATUS_FILTER.ACTIVE);
  params.append(LINK_FACET_KEYS.expiration, LINK_EXPIRATION_FILTER.NO_EXPIRY);
  params.append(LINK_FACET_KEYS.expiration, LINK_EXPIRATION_FILTER.SCHEDULED);
  if (search) params.set("name", search);
  if (dataRoomId) params.set("dataRoomId", dataRoomId);
  return `/api/v1/links?${params.toString()}`;
}

export default function useLinkOptions({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  dataRoomId,
  enabled = true,
}: LinkOptionsInput) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const { search, setSearch, debouncedSearch } = useOptionSearch();
  const queryEnabled = enabled && Boolean(organizationSlug || organizationId);

  const key = orgDataKey(
    queryEnabled ? linkOptionsUrl(debouncedSearch, dataRoomId) : null,
    organizationSlug,
    organizationId,
  );

  const { data, isPending } = useQuery({
    ...apiQueryOptions<WireLinks>(
      key,
      "hooks/query/content/useLinkOptions:key",
      (url, init) => fetcherSchema(url, linksResponseSchema, init),
    ),
    select: reviveLinkDates,
    placeholderData: keepPreviousData<WireLinks>(key),
  });

  // A pick must stay resolvable after the search moves past it.
  const seen = useRef(new Map<string, Link>());
  const linksList = data?.links;
  useEffect(() => {
    for (const link of linksList ?? []) seen.current.set(link.id, link);
  }, [linksList]);
  const byId = useCallback(
    (id: string): Link | null => seen.current.get(id) ?? null,
    [],
  );

  return {
    options: data?.links ?? EMPTY_LINK_OPTIONS,
    byId,
    search,
    setSearch,
    isPending: Boolean(key) && isPending,
  };
}
