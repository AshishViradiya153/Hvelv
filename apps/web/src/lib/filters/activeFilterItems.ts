import { formatDate } from "@hvelv/shared/lib/format";
import type { TableActiveFilter } from "@hvelv/ui/components/dataTable/activeFilters";

export function formatDateFilterLabel(
  prefix: string,
  fromIso: string | undefined,
  toIso: string | undefined,
  timeZone: string,
): string {
  const from = fromIso
    ? formatDate(new Date(fromIso), {
        timeZone,
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : undefined;
  // `toIso` is an exclusive end (next midnight): label the last covered
  // day, matching the picker and `formatRangeLabel`.
  const toDate = toIso ? new Date(toIso) : undefined;
  const to = toDate
    ? formatDate(new Date(toDate.getTime() - 1), {
        timeZone,
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : undefined;
  if (from && to) return `${prefix}: ${from} – ${to}`;
  if (from) return `${prefix}: from ${from}`;
  if (to) return `${prefix}: until ${to}`;
  return prefix;
}

export function createActiveFilterChip(
  id: string,
  label: string,
  onRemove: () => void,
  options: {
    tooltip?: string | undefined;
    removeTooltip: string;
  },
): TableActiveFilter {
  return {
    id,
    label,
    tooltip: options.tooltip ?? label,
    removeTooltip: options.removeTooltip,
    onRemove,
  };
}

export function mergeActiveFilterItems(
  ...groups: TableActiveFilter[][]
): TableActiveFilter[] {
  return [...new Map(groups.flat().map((item) => [item.id, item])).values()];
}
