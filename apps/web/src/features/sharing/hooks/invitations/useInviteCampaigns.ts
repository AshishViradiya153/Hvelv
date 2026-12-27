"use client";

import * as React from "react";
import { useInfiniteQuery, type InfiniteData } from "@tanstack/react-query";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { campaignsPath } from "@/features/sharing/shared/invitations/apiPaths.ts";
import {
  inviteCampaignsResponseSchema,
  type InviteCampaigns,
} from "@/features/sharing/shared/invitations/clientTypes";
import { fetcherSchema } from "@/lib/fetcher";
import { disabledQueryKey, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";

const EMPTY_PENDING: InviteCampaigns["pending"] = [];
const EMPTY_HISTORY: InviteCampaigns["history"] = [];

interface InviteCampaignsOptions {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  linkId: string;
  enabled?: boolean | undefined;
}

export default function useInviteCampaigns({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  linkId,
  enabled = true,
}: InviteCampaignsOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const basePath = campaignsPath(organizationSlug ?? "", linkId);
  const queryEnabled =
    enabled && Boolean(organizationSlug || organizationId) && Boolean(linkId);
  const key = queryEnabled
    ? orgDataKey(basePath, organizationSlug, organizationId)
    : null;

  /* eslint-disable @tanstack/query/exhaustive-deps -- basePath is encoded in the org-scoped key */
  const query = useInfiniteQuery<
    InviteCampaigns,
    Error,
    InfiniteData<InviteCampaigns, string | null>,
    readonly unknown[],
    string | null
  >({
    queryKey: key ? ([key] as const) : disabledQueryKey("invite-campaigns"),
    queryFn: ({ pageParam, signal }) =>
      fetcherSchema(
        pageParam
          ? `${basePath}?after=${encodeURIComponent(pageParam)}`
          : basePath,
        inviteCampaignsResponseSchema,
        { signal },
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.historyNextCursor ?? undefined,
    enabled: Boolean(queryEnabled && key !== null),
  });
  /* eslint-enable @tanstack/query/exhaustive-deps */

  const pages = query.data?.pages;
  // Pending campaigns come from the first page only (later pages skip them).
  const pending = pages?.[0]?.pending ?? EMPTY_PENDING;
  const history = React.useMemo(
    () => (pages ? pages.flatMap((page) => page.history) : EMPTY_HISTORY),
    [pages],
  );

  const { fetchNextPage } = query;
  const loadMoreHistory = React.useCallback(() => {
    void fetchNextPage();
  }, [fetchNextPage]);

  return {
    pending,
    history,
    hasMoreHistory: query.hasNextPage,
    loadMoreHistory,
    isFetchingMoreHistory: query.isFetchingNextPage,
    isPending: queryPending(key, query.data, query.error),
    isFetching: query.isFetching,
    error: query.error,
    refetch: query.refetch,
  };
}
