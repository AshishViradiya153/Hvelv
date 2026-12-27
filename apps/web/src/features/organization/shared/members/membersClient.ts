"use client";

import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useQueryState } from "nuqs";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import {
  contentFilterArrayParser,
  useResetPageBeyondCount,
  useResetPageOnFilter,
  useServedPage,
} from "@/features/content";
import {
  clampMembersPerPage,
  MEMBERS_DEFAULT_PER_PAGE,
  MEMBERS_DEFAULT_SORT,
  MEMBERS_JOINED_FROM_KEY,
  MEMBERS_JOINED_TO_KEY,
  MEMBERS_PAGE_KEY,
  MEMBERS_PER_PAGE_KEY,
  MEMBERS_ROLE_FILTER_KEY,
  MEMBERS_SORT_KEY,
  MEMBERS_USER_FILTER_KEY,
  orgMembersSchema,
  type OrgMembers,
} from "@/features/organization/shared/members";
import { toMemberWithDate } from "@/features/organization/shared/members/memberUtils.ts";
import {
  useTableDateRange,
  useTableMultiFilter,
  useTablePageState,
  useTablePerPageState,
  useTableSortState,
  useTableTextFilterState,
} from "@/hooks/query/useTableUrlState";
import { fetcherSchema } from "@/lib/fetcher";
import { membersListUrl } from "@/lib/query/keys";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";
import { keepPreviousData } from "@/lib/query/placeholder";

const orgMembersResponseSchema = z
  .object({ data: orgMembersSchema })
  .transform((v) => v.data);

/** Stable identities while pending: fresh arrays per render bust downstream memos. */
const EMPTY_MEMBERS: ReturnType<typeof toMemberWithDate>[] = [];
const EMPTY_ROLE_IDS: string[] = [];

function useMembersListQuery(organizationSlug: string) {
  const { page, setPage } = useTablePageState(MEMBERS_PAGE_KEY);
  const perPage = useTablePerPageState(
    MEMBERS_PER_PAGE_KEY,
    MEMBERS_DEFAULT_PER_PAGE,
    clampMembersPerPage,
  );
  const { sortParam } = useTableSortState(
    MEMBERS_SORT_KEY,
    MEMBERS_DEFAULT_SORT,
  );
  const user = useTableTextFilterState(MEMBERS_USER_FILTER_KEY);
  const roles = useTableMultiFilter(MEMBERS_ROLE_FILTER_KEY);
  const [, setRolesParam] = useQueryState(
    MEMBERS_ROLE_FILTER_KEY,
    contentFilterArrayParser,
  );
  const toggleRole = useCallback(
    (role: string) => {
      void setRolesParam((prev) => {
        const current = prev ?? [];
        return current.includes(role)
          ? current.filter((value) => value !== role)
          : [...current, role];
      });
    },
    [setRolesParam],
  );
  const clearRoles = useCallback(() => {
    void setRolesParam(null);
  }, [setRolesParam]);
  const joinedAt = useTableDateRange(
    MEMBERS_JOINED_FROM_KEY,
    MEMBERS_JOINED_TO_KEY,
  );

  const filterKey = useMemo(
    () =>
      [
        organizationSlug,
        user ?? "",
        roles?.join("\0") ?? "",
        joinedAt.fromIso ?? "",
        joinedAt.toIso ?? "",
      ].join("|"),
    [organizationSlug, user, roles, joinedAt.fromIso, joinedAt.toIso],
  );

  useResetPageOnFilter(filterKey, page, setPage);

  return {
    page,
    setPage,
    perPage,
    sortParam,
    user,
    roles,
    toggleRole,
    clearRoles,
    joinedAt,
  };
}

function useMembersFetch(
  options: OrgScope & {
    page: number;
    perPage: number;
    sortParam?: string | undefined;
    user?: string | undefined;
    roles?: string[] | undefined;
    joinedAt?:
      { fromIso?: string | undefined; toIso?: string | undefined } | undefined;
    enabled: boolean;
  },
) {
  const key = useMemo(() => {
    if (
      !options.enabled ||
      !(options.organizationSlug || options.organizationId)
    )
      return null;
    return orgDataKey(
      membersListUrl({
        page: options.page,
        perPage: options.perPage,
        sort: options.sortParam,
        user: options.user,
        roles: options.roles,
        joinedAt: options.joinedAt,
      }),
      options.organizationSlug,
      options.organizationId,
    );
  }, [
    options.enabled,
    options.organizationSlug,
    options.organizationId,
    options.page,
    options.perPage,
    options.sortParam,
    options.user,
    options.roles,
    options.joinedAt,
  ]);

  return useQuery({
    ...apiQueryOptions<OrgMembers>(
      key,
      "lib/organization/membersClient:key",
      (url, init) => fetcherSchema(url, orgMembersResponseSchema, init),
    ),
    placeholderData: keepPreviousData(key),
  });
}

export function useMembersTableData(
  organizationSlug: string,
  enabled = true,
  organizationId?: string,
) {
  const identity = useOrgQueryIdentity({ organizationSlug, organizationId });
  const {
    page,
    setPage,
    perPage,
    sortParam,
    user,
    roles,
    toggleRole,
    clearRoles,
    joinedAt,
  } = useMembersListQuery(identity.organizationSlug ?? organizationSlug);

  const listEnabled =
    enabled && Boolean(identity.organizationSlug || identity.organizationId);

  const { data, error, refetch, isFetching, isPlaceholderData } =
    useMembersFetch({
      organizationSlug: identity.organizationSlug ?? "",
      organizationId: identity.organizationId,
      page,
      perPage,
      sortParam,
      user,
      roles,
      joinedAt,
      enabled: listEnabled,
    });

  useServedPage(data?.servedPage, page, setPage, isPlaceholderData);
  const pageCount = Math.max(data?.pageCount ?? 1, 1);
  useResetPageBeyondCount(page, pageCount, setPage, undefined, {
    enabled: data !== undefined,
  });

  const members = useMemo(
    () => (data ? data.members.map(toMemberWithDate) : EMPTY_MEMBERS),
    [data],
  );
  return {
    members,
    total: data?.total ?? 0,
    pageCount,
    perPage,
    roles: roles ?? EMPTY_ROLE_IDS,
    toggleRole,
    clearRoles,
    isPending: listEnabled && !data && !error,
    isFetching: listEnabled && isFetching,
    error,
    refetch,
  };
}
