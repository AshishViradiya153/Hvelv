"use client";

import { useEffect, useMemo, useRef } from "react";
import { parseAsBoolean, useQueryState } from "nuqs";

import { NUQS_OPTIONS } from "@hvelv/shared/lib/nuqs";

import { useLinkListFilters } from "@/features/content/hooks/filters/links/useLinkListFilters";
import {
  mergeLinkFacetFilters,
  type LinkFacetFilters,
} from "@/features/content/shared/filters/linkFilterParams.ts";
import {
  LINKS_DEFAULT_SORT,
  LINKS_PER_PAGE,
  LINKS_TABLE_PAGE_KEY,
  LINKS_TABLE_PER_PAGE_KEY,
} from "@/features/content/shared/links/linksParams.ts";
import { useResetPageBeyondCount } from "@/features/content/shared/tables/params/pageReset.ts";
import { useServedPage } from "@/features/content/shared/tables/params/servedPage.ts";
import { useLinks } from "@/features/links";
import {
  useTableMultiFilter,
  useTablePageState,
  useTablePerPageState,
  useTableSortState,
  useTableTextFilterState,
} from "@/hooks/query/useTableUrlState";
import type { OrgScope } from "@/lib/query/orgScope";

export {
  LINKS_TABLE_PAGE_KEY,
  LINKS_TABLE_PER_PAGE_KEY,
} from "@/features/content/shared/links/linksParams.ts";

type LinksListQueryOptions = {
  fileRequestMode?: boolean | undefined;
  isDocumentLinks?: boolean | undefined;
};

function useLinksListQuery(options: LinksListQueryOptions = {}) {
  const linkTableFilters = useLinkListFilters();
  const { page, setPage } = useTablePageState(LINKS_TABLE_PAGE_KEY);
  const perPage = useTablePerPageState(
    LINKS_TABLE_PER_PAGE_KEY,
    LINKS_PER_PAGE,
  );
  const { sort, sortParam: sortKey } = useTableSortState(
    "linksSort",
    LINKS_DEFAULT_SORT,
  );

  const name = useTableTextFilterState("name");
  const tagIds = useTableMultiFilter("tagId");
  const tagIdsKey = tagIds && tagIds.length > 0 ? tagIds.join("\0") : undefined;
  const [isArchivedParam] = useQueryState(
    "isArchived",
    parseAsBoolean.withOptions(NUQS_OPTIONS),
  );
  const isArchived = isArchivedParam === true;

  const facetFilters = useMemo(
    (): LinkFacetFilters =>
      mergeLinkFacetFilters(linkTableFilters.facetFilters, {
        fileRequestMode: options.fileRequestMode,
        isDocumentLinks: options.isDocumentLinks,
      }) ?? {},
    [
      linkTableFilters.facetFilters,
      options.fileRequestMode,
      options.isDocumentLinks,
    ],
  );

  const facetFiltersKey = useMemo(
    () => JSON.stringify(facetFilters),
    [facetFilters],
  );

  const createdFromIso = linkTableFilters.createdDateFilter.fromIso;
  const createdToIso = linkTableFilters.createdDateFilter.toIso;
  const expiresFromIso = linkTableFilters.expiresDateFilter.fromIso;
  const expiresToIso = linkTableFilters.expiresDateFilter.toIso;

  const filterKey = useMemo(
    () =>
      [
        sortKey,
        name,
        tagIdsKey,
        isArchived,
        facetFiltersKey,
        createdFromIso,
        createdToIso,
        expiresFromIso,
        expiresToIso,
      ].join("|"),
    [
      sortKey,
      name,
      tagIdsKey,
      isArchived,
      facetFiltersKey,
      createdFromIso,
      createdToIso,
      expiresFromIso,
      expiresToIso,
    ],
  );

  const previousFilterKey = useRef(filterKey);

  useEffect(() => {
    if (previousFilterKey.current === filterKey) return;
    previousFilterKey.current = filterKey;
    if (page !== 1) {
      void setPage(1);
    }
  }, [filterKey, page, setPage]);

  return {
    page,
    setPage,
    perPage,
    sort,
    sortParam: sortKey,
    name,
    tagIds: tagIds && tagIds.length > 0 ? tagIds : undefined,
    isArchived,
    linkTableFilters,
    facetFilters,
    createdDateFilter: linkTableFilters.createdDateFilter,
    expiresDateFilter: linkTableFilters.expiresDateFilter,
  };
}

type LinksTableOptions = OrgScope & {
  documentId?: string | undefined;
  dataRoomId?: string | undefined;
  groupId?: string | undefined;
  enabled?: boolean | undefined;
  fileRequestMode?: boolean | undefined;
  isDocumentLinks?: boolean | undefined;
};

export function useLinksTableData({
  organizationSlug,
  organizationId,
  documentId,
  dataRoomId,
  groupId,
  enabled = true,
  fileRequestMode,
  isDocumentLinks,
}: LinksTableOptions) {
  const {
    page,
    setPage,
    perPage,
    sort,
    sortParam: sortKey,
    name,
    tagIds,
    isArchived,
    linkTableFilters,
    facetFilters,
    createdDateFilter,
    expiresDateFilter,
  } = useLinksListQuery({ fileRequestMode, isDocumentLinks });

  const listEnabled = enabled && Boolean(organizationSlug || organizationId);

  const {
    links,
    total,
    pageCount,
    servedPage,
    isPlaceholderData,
    emptyReason,
    isFetching,
    isPending,
    error,
    refetch,
  } = useLinks({
    organizationSlug,
    organizationId,
    documentId,
    dataRoomId,
    groupId,
    page,
    perPage,
    // Omit the default sort so the observer key matches the RSC seed key.
    sort: sortKey ? sort : undefined,
    name,
    tagIds,
    isArchived,
    dateFilter: createdDateFilter,
    expiresDateFilter,
    facetFilters,
    enabled: listEnabled,
  });

  useServedPage(servedPage, page, setPage, isPlaceholderData);
  useResetPageBeyondCount(page, pageCount, setPage, undefined, {
    enabled: !isPending,
  });

  return {
    links,
    total,
    pageCount,
    emptyReason,
    perPage,
    isPending: listEnabled && isPending,
    isFetching,
    error,
    refetch,
    linkTableFilters,
    isArchived,
  };
}
