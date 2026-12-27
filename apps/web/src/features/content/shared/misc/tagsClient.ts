"use client";

import { MAX_PER_PAGE } from "@hvelv/shared/api/pagination";
import { clampListPerPage } from "@hvelv/shared/lib/listParams";

import { useCatalogTable } from "@/features/content/shared/tables/selection/catalogTable.ts";
import { useTags, type Tag } from "@/features/tags";

export const TAG_PAGE_KEY = "tagPage";
export const TAG_PER_PAGE_KEY = "tagPerPage";
export const TAG_SORT_KEY = "tagsSort";
const TAG_NAME_KEY = "name";

const TAG_DEFAULT_PER_PAGE = 10;
const TAG_MAX_PER_PAGE = MAX_PER_PAGE;

export type TagSortId = "name" | "links" | "createdAt";

function clampTagPerPage(perPage: number | undefined): number {
  return clampListPerPage(perPage, {
    defaultPerPage: TAG_DEFAULT_PER_PAGE,
    maxPerPage: TAG_MAX_PER_PAGE,
  });
}

function compareTags(a: Tag, b: Tag, sortId: TagSortId, desc: boolean): number {
  const dir = desc ? -1 : 1;
  if (sortId === "name") {
    return a.name.localeCompare(b.name) * dir;
  }
  if (sortId === "links") {
    const diff = a._count.links - b._count.links;
    if (diff !== 0) return diff * dir;
    return a.name.localeCompare(b.name);
  }
  return (
    (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * dir
  );
}

export function useTagTable(organizationSlug: string, enabled = true) {
  const { tags, isPending, isFetching, error, refetch } = useTags({
    organizationSlug,
    enabled,
  });

  const result = useCatalogTable<Tag, TagSortId>(
    organizationSlug,
    {
      rows: tags,
      isPending,
      error,
      keys: {
        page: TAG_PAGE_KEY,
        perPage: TAG_PER_PAGE_KEY,
        sort: TAG_SORT_KEY,
        name: TAG_NAME_KEY,
      },
      defaultPerPage: TAG_DEFAULT_PER_PAGE,
      clampPerPage: clampTagPerPage,
      defaultSort: { id: "createdAt", desc: true },
      compare: compareTags,
    },
    enabled,
  );

  return {
    tags: result.rows,
    total: result.total,
    pageCount: result.pageCount,
    perPage: result.perPage,
    isPending: result.isPending,
    isFetching: enabled && Boolean(organizationSlug) && isFetching,
    error: result.error,
    refetch,
  };
}
