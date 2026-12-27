"use client";

import { useQuery } from "@tanstack/react-query";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions, countEnvelopeSchema } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import { apiOrgNodesCountUrl } from "@/lib/utils/routes/apiRoutes";

interface OrgFolderCountOptions {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  enabled?: boolean | undefined;
}

export default function useOrgFolderCount({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  enabled = true,
}: OrgFolderCountOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled = enabled && Boolean(organizationSlug || organizationId);
  const key = orgDataKey(
    queryEnabled ? apiOrgNodesCountUrl(organizationSlug) : null,
    organizationSlug,
    organizationId,
  );

  const { data, isFetching, error, refetch } = useQuery({
    ...apiQueryOptions<{ count: number }>(
      key,
      "hooks/query/content/useOrgFolderCount:key",
      (url, init) => fetcherSchema(url, countEnvelopeSchema, init),
    ),
  });

  return {
    count: data?.count ?? 0,
    isPending: Boolean(key && data === undefined && !error),
    isFetching,
    error,
    refetch,
  };
}
