"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { useListPageSetter } from "@/features/content/hooks/filters/shared/useListPageSetter";
import type {
  ContentNodeRow,
  ContentNodesPage,
} from "@/features/content/server/queries/shared/contentNodes";
import {
  useResetPageBeyondCount,
  useResetPageOnFilter,
} from "@/features/content/shared/tables/params/pageReset.ts";
import { useServedPage } from "@/features/content/shared/tables/params/servedPage.ts";
import {
  toContentListQuery,
  type ContentListFields,
} from "@/features/content/shared/tables/params/toContentListQuery.ts";
import type { ContentFilter } from "@/lib/constants";
import { fetcherSchema } from "@/lib/fetcher";
import {
  buildContentParams,
  toContentQueryString,
} from "@/lib/query/contentListQuery";
import { wireContentNodesPageResponseSchema } from "@/lib/query/contentNodesSchema";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";
import { keepPreviousData, queryScopeKey } from "@/lib/query/placeholder";
import {
  apiPersonalContentUrl,
  getApiRoomContentUrl,
} from "@/lib/utils/routes/apiRoutes";

type ContentNodesQuery = OrgScope & {
  dataroomId?: string | null | undefined;
  activeFilter?: ContentFilter | undefined;
  space?: "library" | "personal" | undefined;
  folderId?: string | null | undefined;
  tagIds?: string[] | undefined;
  enabled?: boolean | undefined;
} & ContentListFields;

// Distributive over the row union so variant fields stay typed.
type WireContentNodeRow = ContentNodeRow extends unknown
  ? Omit<ContentNodeRow, "createdAt" | "deletedAt"> & {
      createdAt: string;
      deletedAt: string | null;
    }
  : never;

type WireContentNodesPage = Omit<ContentNodesPage, "items"> & {
  items: WireContentNodeRow[];
};

const EMPTY_ITEMS: ContentNodeRow[] = [];

export function useContentNodes({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  dataroomId,
  activeFilter,
  space = "library",
  folderId,
  tagIds,
  enabled = true,
  ...listParams
}: ContentNodesQuery) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const page = listParams.contentPage;
  const setPage = useListPageSetter("content");

  const filterKey = [
    activeFilter ?? "",
    folderId ?? "",
    (tagIds ?? []).join(","),
    listParams.contentSort ?? "",
    listParams.contentName ?? "",
    listParams.cCf ?? "",
    listParams.cCt ?? "",
    listParams.documentsUser ?? "",
    listParams.documentsDataRoom ?? "",
    listParams.documentsUploadedBy ?? "",
    (listParams.documentsTypes ?? []).join(","),
    listParams.documentsViewStatus ?? "",
    listParams.documentsLinkStatus ?? "",
    listParams.documentsAgreement ?? "",
    listParams.documentsLibrary ?? "",
    String(listParams.contentPerPage),
    dataroomId ?? "",
    space,
  ].join("|");
  useResetPageOnFilter(filterKey, page, setPage);

  const queryParams = toContentListQuery(listParams, {
    activeFilter,
    folderId,
    tagIds,
  });
  const url = dataroomId
    ? getApiRoomContentUrl(
        organizationSlug ?? "",
        dataroomId,
        buildContentParams(queryParams),
      )
    : space === "personal"
      ? apiPersonalContentUrl(buildContentParams(queryParams))
      : `/api/v1/content?${toContentQueryString(queryParams)}`;
  const queryKey = enabled
    ? orgDataKey(url, organizationSlug, organizationId)
    : null;

  const query = useQuery({
    ...apiQueryOptions<WireContentNodesPage>(
      queryKey,
      "hooks/query/content/useContentNodes:nodes",
      (url, init) =>
        fetcherSchema(url, wireContentNodesPageResponseSchema, init),
    ),
    placeholderData: keepPreviousData<WireContentNodesPage>(queryKey),
    // Wire dates are ISO strings (fetcher is plain JSON.parse); revive the
    // two Date fields so row types stay honest for Date consumers.
    select: (wire): ContentNodesPage => ({
      ...wire,
      // Spread widens the union to common keys; the cast restores the
      // variant shape the wire items actually carried through.
      items: wire.items.map(
        (item) =>
          ({
            ...item,
            createdAt: new Date(item.createdAt),
            deletedAt: item.deletedAt ? new Date(item.deletedAt) : null,
          }) as ContentNodeRow,
      ),
    }),
  });

  const items = query.data?.items ?? EMPTY_ITEMS;
  const total = query.data?.total ?? 0;
  const reachableTotal = query.data?.reachableTotal ?? total;
  const pageCount =
    query.isPending || query.isPlaceholderData || query.isError
      ? page
      : query.data.pageCount;
  useServedPage(query.data?.servedPage, page, setPage, query.isPlaceholderData);
  useResetPageBeyondCount(page, pageCount, setPage);
  const isPending = Boolean(queryKey) && query.isPending && items.length === 0;
  const isFetching = query.isFetching;
  const { error, refetch } = query;

  return useMemo(
    () => ({
      items,
      scopeKey: queryScopeKey(queryKey ?? url),
      total,
      reachableTotal,
      pageCount,
      isPending,
      isFetching,
      error,
      refetch,
    }),
    [
      items,
      queryKey,
      url,
      total,
      reachableTotal,
      pageCount,
      isPending,
      isFetching,
      error,
      refetch,
    ],
  );
}
