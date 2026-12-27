"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import {
  useResetPageBeyondCount,
  useResetPageOnFilter,
  useServedPage,
} from "@/features/content";
import {
  clampInvitationsPerPage,
  INCOMING_INVITATIONS_KEY,
  INVITATIONS_ROLE_FILTER_KEY,
  invitationsSchema,
  INVITE_EMAIL_KEY,
  INVITES_PAGE_KEY,
  INVITES_PER_PAGE,
  INVITES_SORT_KEY,
  PENDING_INVITATIONS_KEY,
  PENDING_INVITES_PAGE_KEY,
  PENDING_INVITES_SORT_KEY,
  type Invitations,
} from "@/features/organization/shared/members/invitations.ts";
import type { Invitation } from "@/features/sharing";
import {
  useTableMultiFilter,
  useTablePageState,
  useTablePerPageState,
  useTableSortState,
  useTableTextFilterState,
} from "@/hooks/query/useTableUrlState";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";
import { keepPreviousData } from "@/lib/query/placeholder";

export type InvitationsTableVariant = "pending" | "incoming";

const inviteCountSchema = z.looseObject({ count: z.number() });

const invitationsResponseSchema = z
  .object({ data: invitationsSchema })
  .transform((v) => v.data);
const inviteCountResponseSchema = z
  .object({ data: inviteCountSchema })
  .transform((v) => v.data);

const EMPTY_INVITATIONS: Invitation[] = [];

function toInvitation(row: Invitations["invitations"][number]): Invitation {
  return {
    ...row,
    expiresAt: new Date(row.expiresAt),
    createdAt: new Date(row.createdAt),
  };
}

function useInvitationsListQuery(
  organizationSlug: string,
  variant: InvitationsTableVariant,
) {
  const pageKey =
    variant === "pending" ? PENDING_INVITES_PAGE_KEY : INVITES_PAGE_KEY;
  const perPageKey =
    variant === "pending" ? PENDING_INVITATIONS_KEY : INCOMING_INVITATIONS_KEY;
  const sortKey =
    variant === "pending" ? PENDING_INVITES_SORT_KEY : INVITES_SORT_KEY;

  const { page, setPage } = useTablePageState(pageKey);
  const perPage = useTablePerPageState(
    perPageKey,
    INVITES_PER_PAGE,
    clampInvitationsPerPage,
  );
  const { sortParam } = useTableSortState(sortKey, [
    { id: "expiresAt", desc: false },
  ]);
  const email = useTableTextFilterState(INVITE_EMAIL_KEY);
  const roles = useTableMultiFilter(INVITATIONS_ROLE_FILTER_KEY);

  const filterKey = useMemo(
    () =>
      [variant, organizationSlug, email ?? "", roles?.join("\0") ?? ""].join(
        "|",
      ),
    [variant, organizationSlug, email, roles],
  );

  useResetPageOnFilter(filterKey, page, setPage);

  return {
    page,
    setPage,
    perPage,
    sortParam,
    email,
    roles,
    pageKey,
    perPageKey,
    sortKey,
  };
}

function useInvitationsFetch(
  options: OrgScope & {
    variant: InvitationsTableVariant;
    page: number;
    perPage: number;
    sortParam?: string | undefined;
    email?: string | undefined;
    roles?: string[] | undefined;
    enabled: boolean;
  },
) {
  const key = useMemo(() => {
    if (
      !options.enabled ||
      !(options.organizationSlug || options.organizationId)
    )
      return null;
    const params = new URLSearchParams();
    params.set("page", String(options.page));
    params.set("perPage", String(options.perPage));
    if (options.sortParam) params.set("sort", options.sortParam);
    if (options.email) params.set("email", options.email);
    if (options.roles?.length) {
      for (const role of options.roles) {
        params.append("role", role);
      }
    }
    if (options.variant === "pending") {
      return orgDataKey(
        `/api/v1/invitations?${params.toString()}`,
        options.organizationSlug,
        options.organizationId,
      );
    }
    return `/api/invitations/incoming?${params.toString()}`;
  }, [
    options.enabled,
    options.organizationSlug,
    options.organizationId,
    options.variant,
    options.page,
    options.perPage,
    options.sortParam,
    options.email,
    options.roles,
  ]);

  return useQuery({
    ...apiQueryOptions<Invitations>(
      key,
      "lib/organization/invitationsClient:list",
      (url, init) => fetcherSchema(url, invitationsResponseSchema, init),
    ),
    placeholderData: keepPreviousData(key),
  });
}

export function useInvitationsTableData(
  organizationSlug: string,
  variant: InvitationsTableVariant,
  organizationId?: string,
) {
  const identity = useOrgQueryIdentity({ organizationSlug, organizationId });
  const {
    page,
    setPage,
    perPage,
    sortParam,
    email,
    roles,
    pageKey,
    perPageKey,
    sortKey,
  } = useInvitationsListQuery(
    identity.organizationSlug ?? organizationSlug,
    variant,
  );

  const listEnabled = Boolean(
    identity.organizationSlug || identity.organizationId,
  );

  const { data, error, isLoading, isFetching, isPlaceholderData, refetch } =
    useInvitationsFetch({
      organizationSlug: identity.organizationSlug ?? "",
      organizationId: identity.organizationId,
      variant,
      page,
      perPage,
      sortParam,
      email,
      roles,
      enabled: listEnabled,
    });

  useServedPage(data?.servedPage, page, setPage, isPlaceholderData);
  const pageCount = Math.max(data?.pageCount ?? 1, 1);
  useResetPageBeyondCount(page, pageCount, setPage, undefined, {
    enabled: data !== undefined,
  });

  const invitations = useMemo(
    () => (data ? data.invitations.map(toInvitation) : EMPTY_INVITATIONS),
    [data],
  );
  return {
    invitations,
    total: data?.total ?? 0,
    pageCount,
    perPage,
    isPending: listEnabled && isLoading,
    isFetching: listEnabled && isFetching,
    error,
    refetch,
    queryKeys: { page: pageKey, perPage: perPageKey, sort: sortKey },
  };
}

export function usePendingInviteCount(
  organizationSlug: string,
  enabled = true,
  organizationId?: string,
) {
  const identity = useOrgQueryIdentity({ organizationSlug, organizationId });
  const key =
    enabled && (identity.organizationSlug || identity.organizationId)
      ? orgDataKey(
          `/api/v1/invitations?countOnly=true`,
          identity.organizationSlug,
          identity.organizationId,
        )
      : null;

  const { data, error, isLoading, refetch } = useQuery({
    ...apiQueryOptions<{ count: number }>(
      key,
      "lib/organization/invitationsClient:pending-count",
      (url, init) => fetcherSchema(url, inviteCountResponseSchema, init),
    ),
  });

  return {
    data,
    error,
    isLoading,
    refetch,
  };
}
