"use client";

import { useMemo } from "react";

import type { TableActiveFilter } from "@hvelv/ui/components/dataTable/activeFilters";

import { createActiveFilterChip } from "@/lib/filters/activeFilterItems";

import type { FilterOption } from "./useSelectFilterActiveItems";

export function useMultiSelectActiveItems(options: {
  chipIdPrefix: string;
  enabled: boolean;
  values: string[];
  options: FilterOption[];
  removeTooltip: string;
  onRemove: (id: string) => void;
}): TableActiveFilter[] {
  const {
    chipIdPrefix,
    enabled,
    values,
    options: items,
    removeTooltip,
    onRemove,
  } = options;

  return useMemo(() => {
    if (!enabled || values.length === 0) return [];

    const nameById = new Map(items.map((item) => [item.id, item.name]));

    return values.map((id) =>
      createActiveFilterChip(
        `${chipIdPrefix}-${id}`,
        nameById.get(id) ?? id,
        () => onRemove(id),
        { removeTooltip },
      ),
    );
  }, [chipIdPrefix, enabled, onRemove, items, removeTooltip, values]);
}
