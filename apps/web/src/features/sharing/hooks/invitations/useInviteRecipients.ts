"use client";

import * as React from "react";
import { useInfiniteQuery, type InfiniteData } from "@tanstack/react-query";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { invitesPath } from "@/features/sharing/shared/invitations/apiPaths.ts";
import {
  linkInvitationsResponseSchema,
  type LinkInvitations,
  type LinkInviteRecipientRow,
} from "@/features/sharing/shared/invitations/clientTypes";
import { mapLinkInvitationRecipients } from "@/features/sharing/shared/invitations/recipients/mapRecipientRows.ts";
import { fetcherSchema } from "@/lib/fetcher";
import { disabledQueryKey, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";

interface InviteRecipientsOptions {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  linkId: string;
  enabled?: boolean | undefined;
}

const EMPTY_RECIPIENTS: LinkInviteRecipientRow[] = [];

export default function useInviteRecipients({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  linkId,
  enabled = true,
}: InviteRecipientsOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const basePath = invitesPath(organizationSlug ?? "", linkId);
  const queryEnabled =
    enabled && Boolean(organizationSlug || organizationId) && linkId;
  const key = queryEnabled
    ? orgDataKey(basePath, organizationSlug, organizationId)
    : null;

  /* eslint-disable @tanstack/query/exhaustive-deps -- basePath is encoded in the org-scoped key */
  const query = useInfiniteQuery<
    LinkInvitations,
    Error,
    InfiniteData<LinkInvitations, string | null>,
    readonly unknown[],
    string | null
  >({
    queryKey: key ? ([key] as const) : disabledQueryKey("invite-recipients"),
    queryFn: ({ pageParam, signal }) =>
      fetcherSchema(
        pageParam
          ? `${basePath}?after=${encodeURIComponent(pageParam)}`
          : basePath,
        linkInvitationsResponseSchema,
        { signal },
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: Boolean(queryEnabled && key !== null),
  });
  /* eslint-enable @tanstack/query/exhaustive-deps */

  const pages = query.data?.pages;
  const recipients = React.useMemo(
    () =>
      pages
        ? mapLinkInvitationRecipients(pages.flatMap((page) => page.recipients))
        : EMPTY_RECIPIENTS,
    [pages],
  );

  const { fetchNextPage } = query;
  const loadMore = React.useCallback(() => {
    void fetchNextPage();
  }, [fetchNextPage]);

  return {
    recipients,
    hasMore: query.hasNextPage,
    loadMore,
    isFetchingNextPage: query.isFetchingNextPage,
    isPending: queryPending(key, query.data, query.error),
    isFetching: query.isFetching,
    error: query.error,
    refetch: query.refetch,
  };
}
