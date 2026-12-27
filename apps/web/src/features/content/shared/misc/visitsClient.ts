"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { viewerVisitsRowPayloadSchema } from "@hvelv/shared/api/schemas/viewers";
import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { ViewerVisits } from "@/features/content/server/queries/viewers/viewerVisits";
import {
  clampContactVisitsPerPage,
  CONTACT_NAME_FILTER_KEY,
  CONTACT_VISITS_PAGE_KEY,
  CONTACT_VISITS_PER_PAGE,
  CONTACT_VISITS_PER_PAGE_KEY,
  CONTACT_VISITS_SORT_KEY,
} from "@/features/content/shared/filters/contactVisits.ts";
import {
  useResetPageBeyondCount,
  useResetPageOnFilter,
} from "@/features/content/shared/tables/params/pageReset.ts";
import {
  useTablePageState,
  useTablePerPageState,
  useTableSortState,
  useTableTextFilterState,
} from "@/hooks/query/useTableUrlState";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import { keepPreviousData } from "@/lib/query/placeholder";

const EMPTY_VIEWER_VISITS: ViewerVisits["visits"] = [];

const viewerVisitsResponseSchema = z
  .object({ data: viewerVisitsRowPayloadSchema })
  .transform((v) => v.data);

function useViewerVisitsListQuery(viewerId: string) {
  const { page, setPage } = useTablePageState(CONTACT_VISITS_PAGE_KEY);
  const perPage = useTablePerPageState(
    CONTACT_VISITS_PER_PAGE_KEY,
    CONTACT_VISITS_PER_PAGE,
    clampContactVisitsPerPage,
  );
  const { sortParam } = useTableSortState(CONTACT_VISITS_SORT_KEY, [
    { id: "viewCount", desc: true },
  ]);
  const contentName = useTableTextFilterState(CONTACT_NAME_FILTER_KEY);

  const filterKey = useMemo(
    () => [viewerId, contentName ?? ""].join("|"),
    [viewerId, contentName],
  );

  useResetPageOnFilter(filterKey, page, setPage);

  return {
    page,
    setPage,
    perPage,
    sortParam,
    contentName,
  };
}

function useViewerVisitsFetch(options: {
  organizationSlug: string;
  organizationId?: string | undefined;
  viewerId: string;
  page: number;
  perPage: number;
  sortParam?: string | undefined;
  contentName?: string | undefined;
  enabled: boolean;
}) {
  const key = useMemo(() => {
    if (
      !options.enabled ||
      !(options.organizationSlug || options.organizationId) ||
      !options.viewerId
    ) {
      return null;
    }
    const params = new URLSearchParams();
    params.set("page", String(options.page));
    params.set("perPage", String(options.perPage));
    if (options.sortParam) params.set("sort", options.sortParam);
    if (options.contentName) params.set("contentName", options.contentName);
    return orgDataKey(
      `/api/v1/contacts/${options.viewerId}?${params.toString()}`,
      options.organizationSlug,
      options.organizationId,
    );
  }, [
    options.enabled,
    options.organizationSlug,
    options.organizationId,
    options.viewerId,
    options.page,
    options.perPage,
    options.sortParam,
    options.contentName,
  ]);

  return useQuery({
    ...apiQueryOptions<ViewerVisits>(
      key,
      "lib/content/visitsClient:key",
      (url, init) => fetcherSchema(url, viewerVisitsResponseSchema, init),
    ),
    placeholderData: keepPreviousData<ViewerVisits>(key),
  });
}

export function useViewerVisitsTableData({
  organizationSlug,
  viewerId,
  organizationId,
  enabled = true,
}: {
  organizationSlug: string;
  viewerId: string;
  organizationId?: string | undefined;
  enabled?: boolean | undefined;
}) {
  const identity = useOrgQueryIdentity({ organizationSlug, organizationId });
  const { page, setPage, perPage, sortParam, contentName } =
    useViewerVisitsListQuery(viewerId);

  const listEnabled =
    enabled &&
    Boolean(identity.organizationSlug || identity.organizationId) &&
    !!viewerId;

  const {
    data,
    error,
    isPending: queryIsPending,
    isFetching,
    refetch,
  } = useViewerVisitsFetch({
    organizationSlug: identity.organizationSlug ?? "",
    organizationId: identity.organizationId,
    viewerId,
    page,
    perPage,
    sortParam,
    contentName,
    enabled: listEnabled,
  });

  const pageCount = Math.max(data?.pageCount ?? 1, 1);
  useResetPageBeyondCount(page, pageCount, setPage, undefined, {
    enabled: data !== undefined,
  });

  return {
    visits: data?.visits ?? EMPTY_VIEWER_VISITS,
    total: data?.total ?? 0,
    pageCount,
    perPage,
    sortParam,
    contentName,
    isPending: listEnabled && queryIsPending,
    isFetching: listEnabled && isFetching,
    error,
    refetch,
    durationsIncomplete: data?.durationsIncomplete ?? false,
  };
}
