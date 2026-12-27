"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import type { TableActiveFilter } from "@hvelv/ui/components/dataTable/activeFilters";

import { createActiveFilterChip } from "@/lib/filters/activeFilterItems";

export function useTagActiveItems(
  selectedTagIds: readonly string[],
  tagOptions: ReadonlyArray<{ id: string; name: string }>,
  removeTagFilter: (id: string) => void,
): TableActiveFilter[] {
  const { t } = useLingui();

  return useMemo(() => {
    if (selectedTagIds.length === 0) return [];

    const nameById = new Map(tagOptions.map((tag) => [tag.id, tag.name]));
    // URL params can repeat an id; one chip (and one key) per tag.
    const uniqueTagIds = [...new Set(selectedTagIds)];

    return uniqueTagIds.map((id) => {
      const tagName = nameById.get(id) ?? id;
      return createActiveFilterChip(
        `tag-filter-${id}`,
        `${t`Tag`}: ${tagName}`,
        () => removeTagFilter(id),
        {
          removeTooltip: t`Remove tag filter`,
        },
      );
    });
  }, [removeTagFilter, selectedTagIds, t, tagOptions]);
}
