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
  ACCESS_DEFAULT_PER_PAGE,
  ACCESS_DEFAULT_SORT,
  ACCESS_FILTER_KEY,
  ACCESS_PAGE_KEY,
  ACCESS_PER_PAGE_KEY,
  ACCESS_ROLE_FILTER_KEY,
  ACCESS_SORT_KEY,
  ACCESS_USER_FILTER_KEY,
  clampAccessPerPage,
  type AccessList,
} from "@/features/datarooms/shared/access/accessList.ts";
import {
  useTableMultiFilter,
  useTablePageState,
  useTablePerPageState,
  useTableSortState,
  useTableTextFilterState,
} from "@/hooks/query/useTableUrlState";
import { fetcherSchema } from "@/lib/fetcher";
import { accessListUrl } from "@/lib/query/keys";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import { keepPreviousData } from "@/lib/query/placeholder";

const EMPTY_ACCESS_MEMBERS: AccessList["members"] = [];

// Mirrors OrganizationMemberRecord (+ hasAccess); kept local to avoid a
// cross-feature barrel value import and its init cycle.
const accessMemberSchema = z.object({
  id: z.string(),
  userId: z.string(),
  role: z.enum(["owner", "admin", "member"]),
  createdAt: z.string(),
  user: z.object({
    id: z.string(),
    name: z.string().nullable(),
    email: z.string(),
    image: z.string().nullable(),
  }),
  hasAccess: z.boolean(),
  excluded: z.boolean().default(false),
});

const accessListSchema = z.object({
  members: z.array(accessMemberSchema),
  total: z.number(),
  pageCount: z.number(),
  servedPage: z.number(),
});

/** The v1 access handler returns the list payload directly (no envelope). */
const accessListResponseSchema = accessListSchema;

function useAccessListQuery(dataroomId: string) {
  const { page, setPage } = useTablePageState(ACCESS_PAGE_KEY);
  const perPage = useTablePerPageState(
    ACCESS_PER_PAGE_KEY,
    ACCESS_DEFAULT_PER_PAGE,
    clampAccessPerPage,
  );
  const { sortParam } = useTableSortState(ACCESS_SORT_KEY, ACCESS_DEFAULT_SORT);
  const user = useTableTextFilterState(ACCESS_USER_FILTER_KEY);
  const roles = useTableMultiFilter(ACCESS_ROLE_FILTER_KEY);
  const access = useTableMultiFilter(ACCESS_FILTER_KEY);

  const filterKey = useMemo(
    () =>
      [
        dataroomId,
        user ?? "",
        roles?.join("\0") ?? "",
        access?.join("\0") ?? "",
      ].join("|"),
    [dataroomId, user, roles, access],
  );

  useResetPageOnFilter(filterKey, page, setPage);

  return {
    page,
    setPage,
    perPage,
    sortParam,
    user,
    roles,
    access,
  };
}

function useAccessFetch(options: {
  organizationSlug: string;
  organizationId?: string | undefined;
  dataroomId: string;
  page: number;
  perPage: number;
  sortParam?: string | undefined;
  user?: string | undefined;
  roles?: string[] | undefined;
  access?: string[] | undefined;
  enabled: boolean;
}) {
  const key = useMemo(() => {
    if (
      !options.enabled ||
      !(options.organizationSlug || options.organizationId) ||
      !options.dataroomId
    ) {
      return null;
    }
    return orgDataKey(
      accessListUrl(options.dataroomId, {
        page: options.page,
        perPage: options.perPage,
        sort: options.sortParam,
        user: options.user,
        roles: options.roles,
        access: options.access,
      }),
      options.organizationSlug,
      options.organizationId,
    );
  }, [
    options.enabled,
    options.organizationSlug,
    options.organizationId,
    options.dataroomId,
    options.page,
    options.perPage,
    options.sortParam,
    options.user,
    options.roles,
    options.access,
  ]);

  return useQuery({
    ...apiQueryOptions<AccessList>(
      key,
      "lib/dataroom/accessClient:key",
      (url, init) => fetcherSchema(url, accessListResponseSchema, init),
    ),
    placeholderData: keepPreviousData(key),
  });
}

export function useAccessTableData(
  organizationSlug: string,
  dataroomId: string,
  enabled = true,
  organizationId?: string,
) {
  const identity = useOrgQueryIdentity({ organizationSlug, organizationId });
  const { page, setPage, perPage, sortParam, user, roles, access } =
    useAccessListQuery(dataroomId);

  const listEnabled =
    enabled &&
    Boolean(identity.organizationSlug || identity.organizationId) &&
    !!dataroomId;

  const { data, error, isLoading, isFetching, isPlaceholderData, refetch } =
    useAccessFetch({
      organizationSlug: identity.organizationSlug ?? "",
      organizationId: identity.organizationId,
      dataroomId,
      page,
      perPage,
      sortParam,
      user,
      roles,
      access,
      enabled: listEnabled,
    });

  useServedPage(data?.servedPage, page, setPage, isPlaceholderData);
  const pageCount = Math.max(data?.pageCount ?? 1, 1);
  useResetPageBeyondCount(page, pageCount, setPage, undefined, {
    enabled: data !== undefined,
  });

  return {
    members: data?.members ?? EMPTY_ACCESS_MEMBERS,
    total: data?.total ?? 0,
    pageCount,
    perPage,
    isPending: listEnabled && isLoading,
    isFetching: listEnabled && isFetching,
    error,
    refetch,
  };
}
