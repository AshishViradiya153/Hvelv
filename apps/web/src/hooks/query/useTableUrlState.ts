"use client";

import { useEffect, useMemo } from "react";
import { useQueryState } from "nuqs";

import { MAX_PER_PAGE } from "@hvelv/shared/api/pagination";

import {
  contentFilterArrayParser,
  contentFilterStringParser,
  getListPerPageParser,
  getTableSortParser,
  listPageParser,
} from "@/features/content/shared/tables/params/tableNuqs";
import { MAX_FILTER_IDS } from "@/lib/constants/filterLimits";
import {
  sortingToApiParam,
  type ColumnSortParam,
} from "@/lib/parsers/columnSortParam";

export function useTablePageState(pageKey: string) {
  const [page, setPage] = useQueryState(pageKey, listPageParser);
  return { page, setPage };
}

export function useTablePerPageState(
  perPageKey: string,
  defaultPerPage: number,
  clampPerPage?: (perPage: number) => number,
  maxPerPage = MAX_PER_PAGE,
) {
  const [value, setValue] = useQueryState(
    perPageKey,
    getListPerPageParser(defaultPerPage, maxPerPage),
  );
  const bounded = clampPerPage ? clampPerPage(value) : value;
  useEffect(() => {
    if (value !== bounded) void setValue(bounded);
  }, [value, bounded, setValue]);
  return bounded;
}

/** Read the same sort key + parser that useDataTable writes. */
export function useTableSortState(
  sortKey: string,
  defaultSort: ColumnSortParam,
) {
  const sortParser = getTableSortParser(defaultSort);
  const [sorting] = useQueryState(sortKey, sortParser);
  const sort = sorting;
  const sortParam = sortingToApiParam(sort, defaultSort);
  return { sort, sortParam };
}

export function useTableTextFilterState(key: string) {
  const [value] = useQueryState(key, contentFilterStringParser);
  return useMemo(() => {
    const trimmed = value?.trim() ?? "";
    return trimmed || undefined;
  }, [value]);
}

export function useTableMultiFilter(key: string) {
  const [value] = useQueryState(key, contentFilterArrayParser);
  return useMemo(() => {
    const filterValues = (value ?? []).flatMap((entry) => {
      const trimmed = entry.trim();
      return trimmed ? [trimmed] : [];
    });
    return filterValues.length > 0
      ? filterValues.slice(0, MAX_FILTER_IDS)
      : undefined;
  }, [value]);
}

export function useTableDateRange(fromKey: string, toKey: string) {
  const [fromIso] = useQueryState(fromKey, contentFilterStringParser);
  const [toIso] = useQueryState(toKey, contentFilterStringParser);
  return useMemo(
    () => ({
      fromIso: fromIso ?? undefined,
      toIso: toIso ?? undefined,
    }),
    [fromIso, toIso],
  );
}
