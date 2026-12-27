"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { fetcherSchema } from "@/lib/fetcher";
import { withCursor } from "@/lib/query/cursor";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import { keepPreviousData } from "@/lib/query/placeholder";

const apiKeySchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  name: z.string(),
  keyPrefix: z.string(),
  role: z.enum(["admin"]),
  dataroomIds: z.array(z.string()).nullable(),
  linkIds: z.array(z.string()).nullable(),
  owner: z.enum(["organization", "personal"]),
  expiresAt: z.string().nullable(),
  lastUsedAt: z.string().nullable(),
  ipAllowlist: z.array(z.string()).nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type ApiKey = z.infer<typeof apiKeySchema>;

const apiKeysPageSchema = z.object({
  data: z.array(apiKeySchema),
  pagination: z.object({
    nextCursor: z.string().nullable(),
    hasMore: z.boolean(),
  }),
});

type ApiKeysPage = z.infer<typeof apiKeysPageSchema>;

const EMPTY_KEYS: ApiKey[] = [];

/** Walk every cursor page (100 per page) so keys beyond the first page stay
 * manageable; a cursor cycle or an empty page ends the walk. */
async function fetchAllApiKeys(
  url: string,
  init?: RequestInit,
): Promise<ApiKeysPage> {
  const first = await fetcherSchema(url, apiKeysPageSchema, init);
  const keys = [...first.data];
  const seen = new Set<string>();
  let cursor = first.pagination.nextCursor;
  while (cursor && !seen.has(cursor)) {
    seen.add(cursor);
    const next = await fetcherSchema(
      withCursor(url, cursor),
      apiKeysPageSchema,
      init,
    );
    if (next.data.length === 0) break;
    keys.push(...next.data);
    cursor = next.pagination.nextCursor;
  }
  // The walk drained the list: the combined result has no next page.
  return { data: keys, pagination: { nextCursor: null, hasMore: false } };
}

export default function useApiKeys({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  enabled = true,
}: {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  enabled?: boolean | undefined;
}) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled = enabled && Boolean(organizationSlug || organizationId);
  const key = orgDataKey(
    queryEnabled ? `/api/v1/api-keys?limit=100` : null,
    organizationSlug,
    organizationId,
  );

  const { data, isFetching, error, refetch } = useQuery({
    ...apiQueryOptions<ApiKeysPage>(
      key,
      "hooks/query/api-keys/useApiKeys:key",
      (url, init) => fetchAllApiKeys(url, init),
    ),
    placeholderData: keepPreviousData(key),
  });

  return {
    keys: data?.data ?? EMPTY_KEYS,
    isPending: queryPending(key, data, error),
    isFetching,
    error,
    refetch,
  };
}
