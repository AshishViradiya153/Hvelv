"use client";

import { useCallback, useMemo, useState } from "react";

import type { DateFilterController } from "@/features/content/hooks/filters/shared/useDateFilter";
import { dateFilterTimestamps } from "@/features/content/shared/tables/params/tableParams.ts";
import type { TagOption } from "@/features/tags";
import { useLocalStorageQuery } from "@/hooks/query/useLocalStorage";

export interface ListFilterable {
  name: string;
  description: string | null;
  createdAt: Date | string;
  tagIds?: string[] | undefined;
}

export function useListFilters<T extends ListFilterable>(
  items: T[],
  tagOptions: TagOption[],
  viewModeKey: string,
) {
  const [search, setSearch] = useState("");
  const [filterTagIds, setFilterTagIds] = useState<string[]>([]);
  const [createdFrom, setCreatedFrom] = useState<string | undefined>();
  const [createdTo, setCreatedTo] = useState<string | undefined>();
  const [viewMode, setViewMode] = useLocalStorageQuery<"list" | "grid">(
    viewModeKey,
    "list",
  );

  const tagById = useMemo(() => {
    const byId = new Map<string, TagOption>();
    for (const tag of tagOptions) {
      byId.set(tag.id, tag);
    }
    return byId;
  }, [tagOptions]);

  const filterTagIdSet = useMemo(() => new Set(filterTagIds), [filterTagIds]);

  const created: DateFilterController = {
    fromIso: createdFrom,
    toIso: createdTo,
    dateFilter: { fromIso: createdFrom, toIso: createdTo },
    isActive: Boolean(createdFrom ?? createdTo),
    applyDateFilter: (from, to) => {
      setCreatedFrom(from);
      setCreatedTo(to);
    },
    clearDateFilter: () => {
      setCreatedFrom(undefined);
      setCreatedTo(undefined);
    },
  };

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const { since, until: untilExclusive } =
      dateFilterTimestamps({ fromIso: createdFrom, toIso: createdTo }) ?? {};

    return items.filter((item) => {
      if (
        filterTagIdSet.size > 0 &&
        !(item.tagIds ?? []).some((id) => filterTagIdSet.has(id))
      ) {
        return false;
      }

      if (since !== undefined || untilExclusive !== undefined) {
        const createdAt = new Date(item.createdAt).getTime();
        if (since !== undefined && createdAt < since) return false;
        if (untilExclusive !== undefined && createdAt >= untilExclusive) {
          return false;
        }
      }

      if (!needle) return true;
      return (
        item.name.toLowerCase().includes(needle) ||
        Boolean(item.description?.toLowerCase().includes(needle))
      );
    });
  }, [createdFrom, createdTo, filterTagIdSet, items, search]);

  const handleTagFilterToggle = useCallback((tagId: string) => {
    setFilterTagIds((current) =>
      current.includes(tagId)
        ? current.filter((id) => id !== tagId)
        : [...current, tagId],
    );
  }, []);

  const clearSearchFromUrl = useCallback(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.searchParams.delete("search");
    url.searchParams.delete("page");
    window.history.replaceState({}, "", url.toString());
  }, []);

  return {
    filtered,
    search,
    setSearch,
    clearSearchFromUrl,
    tagById,
    filterTagIds,
    setFilterTagIds,
    filterTagIdSet,
    handleTagFilterToggle,
    created,
    viewMode,
    setViewMode,
  };
}
