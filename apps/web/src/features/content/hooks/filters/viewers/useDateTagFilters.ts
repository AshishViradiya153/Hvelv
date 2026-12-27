"use client";

import { useCallback, useMemo } from "react";

import type { TableActiveFilter } from "@hvelv/ui/components/dataTable/activeFilters";

import type { DateFilterChip } from "@/features/content/hooks/filters/shared/useActiveFilters";
import type { DateFilterController } from "@/features/content/hooks/filters/shared/useDateFilter";
import { useDateItems } from "@/features/content/hooks/filters/shared/useDateItems";
import { useTagActiveItems } from "@/features/content/hooks/filters/viewers/useTagActiveItems";
import {
  useVerifiedChips,
  type VerifiedFilter,
} from "@/features/content/hooks/filters/viewers/useVerifiedFilter";
import { mergeActiveFilterItems } from "@/lib/filters/activeFilterItems";

export function useDateTagFilters(options: {
  dateFilter: DateFilterController;
  dateChip: DateFilterChip;
  selectedTagIds: readonly string[];
  tagOptions: ReadonlyArray<{ id: string; name: string }>;
  removeTagFilter: (id: string) => void;
  clearTagFilter: () => void;
  verified?: VerifiedFilter | undefined;
}): {
  items: TableActiveFilter[];
  clearAll: () => void;
} {
  const {
    dateFilter,
    dateChip,
    selectedTagIds,
    tagOptions,
    removeTagFilter,
    clearTagFilter,
    verified,
  } = options;

  const dateItems = useDateItems(dateFilter, dateChip);
  const tagItems = useTagActiveItems(
    selectedTagIds,
    tagOptions,
    removeTagFilter,
  );
  const verifiedItems = useVerifiedChips(verified);

  const items = useMemo(
    () => mergeActiveFilterItems(dateItems, tagItems, verifiedItems),
    [dateItems, tagItems, verifiedItems],
  );

  const clearAll = useCallback(() => {
    dateFilter.clearDateFilter();
    clearTagFilter();
    verified?.clear();
  }, [clearTagFilter, dateFilter, verified]);

  return { items, clearAll };
}
