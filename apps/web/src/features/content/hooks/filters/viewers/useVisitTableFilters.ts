"use client";

import { useCallback, useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import type { TableActiveFilter } from "@hvelv/ui/components/dataTable/activeFilters";

import { useActiveFilters } from "@/features/content/hooks/filters/shared/useActiveFilters";
import type { DateFilterController } from "@/features/content/hooks/filters/shared/useDateFilter";
import type { ListValueFilter } from "@/features/content/hooks/filters/shared/useListValueFilter";
import type { VerifiedFilter } from "@/features/content/hooks/filters/viewers/useVerifiedFilter";
import {
  createActiveFilterChip,
  mergeActiveFilterItems,
} from "@/lib/filters/activeFilterItems";

export function useVisitTableFilters(options: {
  dateFilter: DateFilterController;
  verifiedFilter: VerifiedFilter;
  clearViewer: () => void;
  downloadedFilter: ListValueFilter;
  agreementFilter: ListValueFilter;
  internalFilter: ListValueFilter;
}): { items: TableActiveFilter[]; clearAll: () => void } {
  const { t } = useLingui();
  const {
    dateFilter,
    verifiedFilter,
    clearViewer,
    downloadedFilter,
    agreementFilter,
    internalFilter,
  } = options;

  const { items: baseItems, clearAll: baseClearAll } = useActiveFilters(
    dateFilter,
    {
      id: "visit-date",
      dateLabel: t`View date`,
      removeTooltip: t`Remove view date filter`,
    },
    verifiedFilter,
    { clear: clearViewer },
  );

  const extraItems = useMemo<TableActiveFilter[]>(() => {
    const out: TableActiveFilter[] = [];

    if (downloadedFilter.isActive) {
      out.push(
        createActiveFilterChip(
          "visit-downloaded",
          t`Has downloaded`,
          downloadedFilter.clear,
          { removeTooltip: t`Remove "has downloaded" filter` },
        ),
      );
    }

    if (agreementFilter.isActive) {
      out.push(
        createActiveFilterChip(
          "visit-agreement",
          t`Agreement accepted`,
          agreementFilter.clear,
          { removeTooltip: t`Remove "agreement accepted" filter` },
        ),
      );
    }

    if (internalFilter.isActive) {
      out.push(
        createActiveFilterChip(
          "visit-internal",
          t`Internal viewer`,
          internalFilter.clear,
          { removeTooltip: t`Remove "internal viewer" filter` },
        ),
      );
    }

    return out;
  }, [downloadedFilter, agreementFilter, internalFilter, t]);

  const items = useMemo(
    () => mergeActiveFilterItems(baseItems, extraItems),
    [baseItems, extraItems],
  );

  const clearAll = useCallback(() => {
    baseClearAll();
    downloadedFilter.clear();
    agreementFilter.clear();
    internalFilter.clear();
  }, [baseClearAll, downloadedFilter, agreementFilter, internalFilter]);

  return { items, clearAll };
}
