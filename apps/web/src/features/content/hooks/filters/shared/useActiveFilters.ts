"use client";

import { useCallback, useMemo } from "react";

import type { TableActiveFilter } from "@hvelv/ui/components/dataTable/activeFilters";

import type { DateFilterController } from "@/features/content/hooks/filters/shared/useDateFilter";
import { useDateItems } from "@/features/content/hooks/filters/shared/useDateItems";
import {
  useVerifiedChips,
  type VerifiedFilter,
} from "@/features/content/hooks/filters/viewers/useVerifiedFilter";
import { mergeActiveFilterItems } from "@/lib/filters/activeFilterItems";

export type DateFilterChip = {
  id: string;
  dateLabel: string;
  removeTooltip: string;
};

export function useActiveFilters(
  dateFilter: DateFilterController,
  chip: DateFilterChip,
  verified?: VerifiedFilter,
  viewer?: { clear: () => void },
): {
  items: TableActiveFilter[];
  clearAll: () => void;
} {
  const dateItems = useDateItems(dateFilter, chip);
  const verifiedItems = useVerifiedChips(verified);

  const items = useMemo(
    () => mergeActiveFilterItems(dateItems, verifiedItems),
    [dateItems, verifiedItems],
  );

  const clearAll = useCallback(() => {
    dateFilter.clearDateFilter();
    verified?.clear();
    viewer?.clear();
  }, [dateFilter, verified, viewer]);

  return { items, clearAll };
}
