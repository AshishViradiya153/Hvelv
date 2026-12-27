"use client";

import { useMemo } from "react";

import {
  useResetPageBeyondCount,
  useResetPageOnFilter,
} from "@/features/content/shared/tables/params/pageReset.ts";
import {
  useTablePageState,
  useTablePerPageState,
  useTableSortState,
  useTableTextFilterState,
} from "@/hooks/query/useTableUrlState";

export interface CatalogTableOptions<TRow, TSortId extends string> {
  rows: TRow[];
  isPending: boolean;
  error?: unknown;
  keys: {
    page: string;
    perPage: string;
    sort: string;
    name: string;
  };
  defaultPerPage: number;
  clampPerPage: (perPage: number | undefined) => number;
  defaultSort: { id: string; desc: boolean };
  compare: (a: TRow, b: TRow, sortId: TSortId, desc: boolean) => number;
  getRowName?: ((row: TRow) => string) | undefined;
}

const defaultGetRowName = (row: { name?: string | null | undefined }) =>
  row.name ?? "";

/** Fetch the whole catalog, then filter + sort + slice in memory (no server paging). */
export function useCatalogTable<TRow, TSortId extends string>(
  organizationSlug: string,
  options: CatalogTableOptions<TRow, TSortId>,
  enabled = true,
) {
  const { page, setPage } = useTablePageState(options.keys.page);
  const perPage = useTablePerPageState(
    options.keys.perPage,
    options.defaultPerPage,
    options.clampPerPage,
  );
  const { sort } = useTableSortState(options.keys.sort, [options.defaultSort]);
  const sortItems = useMemo(
    () => (sort.length > 0 ? sort : [options.defaultSort]),
    [sort, options.defaultSort],
  );

  const name = useTableTextFilterState(options.keys.name);

  const filterKey = useMemo(
    () => [organizationSlug, name ?? ""].join("|"),
    [organizationSlug, name],
  );

  useResetPageOnFilter(filterKey, page, setPage);

  const { rows, isPending, error, compare } = options;
  const getRowName = (options.getRowName ?? defaultGetRowName) as (
    row: TRow,
  ) => string;

  const filtered = useMemo(() => {
    const q = name?.trim().toLowerCase();
    let out = rows;
    if (q) {
      out = out.filter((row) => getRowName(row).toLowerCase().includes(q));
    }
    return out.toSorted((a, b) => {
      for (const item of sortItems) {
        const result = compare(a, b, item.id as TSortId, item.desc);
        if (result !== 0) return result;
      }
      return 0;
    });
  }, [rows, name, sortItems, compare, getRowName]);

  const total = filtered.length;
  const pageCount = Math.max(total === 0 ? 1 : Math.ceil(total / perPage), 1);
  useResetPageBeyondCount(page, pageCount, setPage, undefined, {
    enabled: !isPending,
  });

  const paged = useMemo(() => {
    const start = (Math.max(page, 1) - 1) * perPage;
    return filtered.slice(start, start + perPage);
  }, [filtered, page, perPage]);

  return {
    rows: paged,
    total,
    pageCount,
    perPage,
    isPending: enabled && !!organizationSlug && isPending,
    error,
  };
}
