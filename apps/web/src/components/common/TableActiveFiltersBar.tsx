"use client";

import { useLingui } from "@lingui/react/macro";

import {
  TableActiveFilters,
  type TableActiveFilter,
} from "@hvelv/ui/components/dataTable/activeFilters";
import { cn } from "@hvelv/ui/lib/utils";

export type TableActiveFiltersBarProps = {
  items: TableActiveFilter[];
  visible?: boolean | undefined;
  onClearAll?: (() => void) | undefined;
  stackAboveActionBar?: boolean | undefined;
  filtersLabel?: string | undefined;
  filtersTooltip?: string | undefined;
  clearAllTooltip?: string | undefined;
};

export function TableActiveFiltersBar({
  items,
  visible = items.length > 0,
  onClearAll,
  stackAboveActionBar = false,
  filtersLabel: filtersLabelProp,
  filtersTooltip: filtersTooltipProp,
  clearAllTooltip: clearAllTooltipProp,
}: TableActiveFiltersBarProps) {
  const { t } = useLingui();

  return (
    <TableActiveFilters
      items={items}
      visible={visible}
      onClearAll={onClearAll}
      filtersLabel={filtersLabelProp ?? t`Filters`}
      filtersTooltip={filtersTooltipProp ?? t`Active filters`}
      clearAllTooltip={clearAllTooltipProp ?? t`Clear all filters`}
      className={cn(stackAboveActionBar && "bottom-24")}
    />
  );
}
