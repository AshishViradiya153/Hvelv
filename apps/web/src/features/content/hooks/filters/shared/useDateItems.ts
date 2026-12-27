"use client";

import { useMemo } from "react";

import type { TableActiveFilter } from "@hvelv/ui/components/dataTable/activeFilters";

import type { DateFilterChip } from "@/features/content/hooks/filters/shared/useActiveFilters";
import type { DateFilterController } from "@/features/content/hooks/filters/shared/useDateFilter";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import {
  createActiveFilterChip,
  formatDateFilterLabel,
} from "@/lib/filters/activeFilterItems";

export function useDateItems(
  controller: DateFilterController,
  options: DateFilterChip,
): TableActiveFilter[] {
  const timeZone = useResolvedTimezone();

  return useMemo(() => {
    if (!controller.isActive) return [];

    const label = formatDateFilterLabel(
      options.dateLabel,
      controller.fromIso,
      controller.toIso,
      timeZone,
    );

    return [
      createActiveFilterChip(options.id, label, controller.clearDateFilter, {
        removeTooltip: options.removeTooltip,
      }),
    ];
  }, [
    controller.clearDateFilter,
    controller.fromIso,
    controller.isActive,
    controller.toIso,
    options.dateLabel,
    options.id,
    options.removeTooltip,
    timeZone,
  ]);
}
