"use client";

import { useCallback, useMemo, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type {
  ContentNodeDocumentRow,
  ContentNodeFolderRow,
  ContentNodeRow,
} from "@/features/content/server";
import { fetcherSchema } from "@/lib/fetcher";
import { buildContentParams } from "@/lib/query/contentListQuery";
import { contentNodesPageResponseSchema } from "@/lib/query/contentNodesSchema";
import { disabledQueryKey, useOptionSearch } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import { keepPreviousData } from "@/lib/query/placeholder";

const PAGE_SIZE = 50;

export type PickerDoc = {
  documentId: string;
  name: string;
};

type Crumb = { id: string; name: string };

const EMPTY_ITEMS: ContentNodeRow[] = [];

function isFolder(row: ContentNodeRow): row is ContentNodeFolderRow {
  return row.kind === "folder";
}

function isDocument(row: ContentNodeRow): row is ContentNodeDocumentRow {
  return row.kind === "document";
}

function isPickerDocument(
  row: ContentNodeRow,
  excludeDocumentId?: string | null,
): row is ContentNodeDocumentRow {
  return (
    isDocument(row) && !row.isAgreement && row.documentId !== excludeDocumentId
  );
}

type PickerOptions = {
  organizationSlug: string;
  organizationId: string;
  excludeDocumentId?: string | null | undefined;
  enabled?: boolean | undefined;
};

export function useLibraryDocumentPicker({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  excludeDocumentId,
  enabled = true,
}: PickerOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });

  const { search, setSearch, debouncedSearch } = useOptionSearch();
  const [path, setPath] = useState<Crumb[]>([]);

  const searching = debouncedSearch.length > 0;
  const folderId = searching ? null : (path[path.length - 1]?.id ?? null);

  const pageUrl = useCallback(
    (page: number): string => {
      const record = buildContentParams({
        activeFilter: "organization",
        folderId,
        page,
        perPage: PAGE_SIZE,
        name: debouncedSearch || undefined,
        // No server-side agreement filter: it excludes folders entirely.
        // Agreements are filtered client-side by isPickerDocument.
      });
      return `/api/v1/content?${new URLSearchParams(record).toString()}`;
    },
    [folderId, debouncedSearch],
  );

  const queryEnabled = enabled && Boolean(organizationSlug || organizationId);
  const key = queryEnabled
    ? orgDataKey(pageUrl(1), organizationSlug, organizationId)
    : null;

  const query = useInfiniteQuery({
    queryKey: key
      ? ([key] as const)
      : disabledQueryKey("hooks/query/content/useLibraryDocumentPicker:nodes"),
    queryFn: ({ pageParam, signal }) =>
      fetcherSchema(pageUrl(pageParam), contentNodesPageResponseSchema, {
        signal,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.servedPage < lastPage.pageCount
        ? lastPage.servedPage + 1
        : undefined,
    enabled: queryEnabled && key !== null,
    placeholderData: keepPreviousData(key),
  });

  const pages = query.data?.pages;
  const rawItems = useMemo<ContentNodeRow[]>(
    () => pages?.flatMap((page) => page.items) ?? EMPTY_ITEMS,
    [pages],
  );

  const folders = useMemo(() => rawItems.filter(isFolder), [rawItems]);

  const documents = useMemo(
    () =>
      rawItems.filter((row): row is ContentNodeDocumentRow =>
        isPickerDocument(row, excludeDocumentId),
      ),
    [rawItems, excludeDocumentId],
  );

  const rowCount = folders.length + documents.length;
  const hasMore = query.hasNextPage;
  const listBusy =
    Boolean(key) &&
    (query.isPending || query.isFetching || query.isFetchingNextPage);
  const initialLoading = listBusy && rowCount === 0;
  const loadingMore = query.isFetchingNextPage;
  const currentFolderName = path[path.length - 1]?.name ?? null;
  const canGoBack = !searching && path.length > 0;

  const drillInto = useCallback(
    (folder: ContentNodeFolderRow) => {
      setSearch("");
      setPath((prev) => [...prev, { id: folder.nodeId, name: folder.name }]);
    },
    [setSearch],
  );

  const goBack = useCallback(() => {
    setSearch("");
    setPath((prev) => prev.slice(0, -1));
  }, [setSearch]);

  const { fetchNextPage } = query;
  const loadMore = useCallback(() => {
    void fetchNextPage();
  }, [fetchNextPage]);

  return {
    search,
    setSearch,
    searching,
    folders,
    documents,
    rowCount,
    hasMore,
    listBusy,
    initialLoading,
    loadingMore,
    error: query.error,
    currentFolderName,
    canGoBack,
    drillInto,
    goBack,
    loadMore,
  };
}
