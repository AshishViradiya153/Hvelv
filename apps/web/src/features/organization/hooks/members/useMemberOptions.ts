"use client";

import { useCallback, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import {
  memberOptionsSchema,
  type MemberOption,
  type MemberOptions,
} from "@/features/organization/shared/members/memberOptions.ts";
import { fetcherSchema } from "@/lib/fetcher";
import {
  apiQueryOptions,
  queryPending,
  useOptionSearch,
} from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import { keepPreviousData } from "@/lib/query/placeholder";

const memberOptionsResponseSchema = z
  .object({ data: memberOptionsSchema })
  .transform((v) => v.data);

const EMPTY_MEMBERS: MemberOption[] = [];
const EMPTY_INCLUDE_IDS: string[] = [];

interface MemberOptionsInput {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  enabled?: boolean | undefined;
  all?: boolean | undefined;
  includeIds?: string[] | undefined;
  dataRoomId?: string | undefined;
}

export default function useMemberOptions({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  enabled = true,
  all = false,
  includeIds: includeIdsProp,
  dataRoomId,
}: MemberOptionsInput = {}) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const { search, setSearch, debouncedSearch } = useOptionSearch();
  const includeIds = includeIdsProp ?? EMPTY_INCLUDE_IDS;

  const params = new URLSearchParams();
  if (dataRoomId) params.set("dataRoomId", dataRoomId);
  if (all) {
    params.set("all", "1");
  } else {
    if (debouncedSearch) params.set("search", debouncedSearch);
    if (includeIds.length > 0) params.set("includeIds", includeIds.join(","));
  }
  const query = params.toString();
  const url = `/api/v1/members/options${query ? `?${query}` : ""}`;

  const queryEnabled = enabled && Boolean(organizationSlug || organizationId);
  const key = orgDataKey(
    queryEnabled ? url : null,
    organizationSlug,
    organizationId,
  );

  const { data, isFetching, error, refetch } = useQuery({
    ...apiQueryOptions<MemberOptions>(
      key,
      "hooks/query/content/useMemberOptions:key",
      (url, init) => fetcherSchema(url, memberOptionsResponseSchema, init),
    ),
    placeholderData: keepPreviousData(key),
  });

  // A pick must stay resolvable after the search moves past it.
  const seen = useRef(new Map<string, MemberOption>());
  const membersList = data?.members;
  useEffect(() => {
    for (const member of membersList ?? []) {
      seen.current.set(member.id, member);
    }
  }, [membersList]);
  const byId = useCallback(
    (id: string): MemberOption | null => seen.current.get(id) ?? null,
    [],
  );

  return {
    members: data?.members ?? EMPTY_MEMBERS,
    truncated: data?.truncated ?? false,
    byId,
    search,
    setSearch,
    isPending: queryPending(key, data, error),
    isFetching,
    error,
    refetch,
  };
}
