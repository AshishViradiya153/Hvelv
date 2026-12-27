"use client";

import { useCallback, useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import type { TableActiveFilter } from "@hvelv/ui/components/dataTable/activeFilters";

import type { DateFilterController } from "@/features/content/hooks/filters/shared/useDateFilter";
import type { ListValueFilter } from "@/features/content/hooks/filters/shared/useListValueFilter";
import { useDateTagFilters } from "@/features/content/hooks/filters/viewers/useDateTagFilters";
import type { VerifiedFilter } from "@/features/content/hooks/filters/viewers/useVerifiedFilter";
import type { Room } from "@/features/datarooms";
import type { TagOption } from "@/features/tags";
import {
  createActiveFilterChip,
  mergeActiveFilterItems,
} from "@/lib/filters/activeFilterItems";

export function useViewerTableFilters(options: {
  dateFilter: DateFilterController;
  verifiedFilter: VerifiedFilter;
  selectedTagIds: readonly string[];
  tagOptions: TagOption[];
  removeTagFilter: (id: string) => void;
  clearTagFilter: () => void;
  downloadedFilter: ListValueFilter;
  invitedFilter: ListValueFilter;
  internalFilter: ListValueFilter;
  roomFilter: ListValueFilter;
  datarooms: Room[];
}): { items: TableActiveFilter[]; clearAll: () => void } {
  const { t } = useLingui();
  const {
    dateFilter,
    verifiedFilter,
    selectedTagIds,
    tagOptions,
    removeTagFilter,
    clearTagFilter,
    downloadedFilter,
    invitedFilter,
    internalFilter,
    roomFilter,
    datarooms,
  } = options;

  const { items: baseItems, clearAll: baseClearAll } = useDateTagFilters({
    dateFilter,
    dateChip: {
      id: "viewer-last-activity",
      dateLabel: t`Last activity`,
      removeTooltip: t`Remove last activity filter`,
    },
    selectedTagIds,
    tagOptions,
    removeTagFilter,
    clearTagFilter,
    verified: verifiedFilter,
  });

  const extraItems = useMemo<TableActiveFilter[]>(() => {
    const out: TableActiveFilter[] = [];

    if (downloadedFilter.isActive) {
      out.push(
        createActiveFilterChip(
          "viewer-downloaded",
          t`Has downloaded`,
          downloadedFilter.clear,
          { removeTooltip: t`Remove "has downloaded" filter` },
        ),
      );
    }

    if (invitedFilter.value === "yes") {
      out.push(
        createActiveFilterChip(
          "viewer-invited",
          t`Invited`,
          invitedFilter.clear,
          {
            removeTooltip: t`Remove invited filter`,
          },
        ),
      );
    } else if (invitedFilter.value === "no") {
      out.push(
        createActiveFilterChip(
          "viewer-invited",
          t`Not invited`,
          invitedFilter.clear,
          { removeTooltip: t`Remove invited filter` },
        ),
      );
    }

    if (internalFilter.value === "yes") {
      out.push(
        createActiveFilterChip(
          "viewer-internal",
          t`Internal`,
          internalFilter.clear,
          { removeTooltip: t`Remove internal filter` },
        ),
      );
    } else if (internalFilter.value === "no") {
      out.push(
        createActiveFilterChip(
          "viewer-internal",
          t`External`,
          internalFilter.clear,
          { removeTooltip: t`Remove internal filter` },
        ),
      );
    }

    if (roomFilter.value) {
      const roomName =
        datarooms.find((room) => room.id === roomFilter.value)?.name ??
        roomFilter.value;
      out.push(
        createActiveFilterChip(
          "viewer-room",
          `${t`Visited`}: ${roomName}`,
          roomFilter.clear,
          { removeTooltip: t`Remove visited data room filter` },
        ),
      );
    }

    return out;
  }, [
    downloadedFilter,
    invitedFilter,
    internalFilter,
    roomFilter,
    datarooms,
    t,
  ]);

  const items = useMemo(
    () => mergeActiveFilterItems(baseItems, extraItems),
    [baseItems, extraItems],
  );

  const clearAll = useCallback(() => {
    baseClearAll();
    downloadedFilter.clear();
    invitedFilter.clear();
    internalFilter.clear();
    roomFilter.clear();
  }, [
    baseClearAll,
    downloadedFilter,
    invitedFilter,
    internalFilter,
    roomFilter,
  ]);

  return { items, clearAll };
}
