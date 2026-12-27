"use client";

import { useMemo } from "react";

import type { TableActiveFilter } from "@hvelv/ui/components/dataTable/activeFilters";

import { createActiveFilterChip } from "@/lib/filters/activeFilterItems";

export type FilterOption = { id: string; name: string };

/** `labelPrefix` / `removeTooltip` arrive pre-translated to stay i18n-agnostic. */
export function useSelectFilterActiveItems(options: {
  id: string;
  enabled: boolean;
  selectedId?: string | undefined;
  options: FilterOption[];
  labelPrefix: string;
  removeTooltip: string;
  clear: () => void;
}): TableActiveFilter[] {
  return useMemo(() => {
    if (!options.enabled || !options.selectedId) return [];

    const label =
      options.options.find((item) => item.id === options.selectedId)?.name ??
      options.selectedId;

    return [
      createActiveFilterChip(
        options.id,
        `${options.labelPrefix}: ${label}`,
        options.clear,
        { removeTooltip: options.removeTooltip },
      ),
    ];
  }, [
    options.clear,
    options.enabled,
    options.id,
    options.labelPrefix,
    options.options,
    options.removeTooltip,
    options.selectedId,
  ]);
}
