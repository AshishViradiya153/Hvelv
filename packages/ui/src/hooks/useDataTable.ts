import * as React from "react";
import {
  useTable,
  type ColumnFiltersState,
  type ColumnVisibilityState,
  type PaginationState,
  type TableState as ReactTableState,
  type RowData,
  type RowSelectionState,
  type SortingState,
  type TableOptions,
  type Updater,
} from "@tanstack/react-table";
import {
  createParser,
  parseAsString,
  useQueryState,
  useQueryStates,
  type SingleParser,
  type SingleParserBuilder,
  type UseQueryStateOptions,
} from "nuqs";
import { useDebouncedCallback } from "use-debounce";

import { MAX_PER_PAGE, PAGE_MAX_OFFSET } from "@hvelv/shared/api/pagination";
import { flushNuqsUpdates } from "@hvelv/shared/lib/nuqs";
import {
  createBoundedArrayParser,
  getSortingStateParser,
} from "@hvelv/ui/lib/parsers";
import { stripUndefined } from "@hvelv/ui/lib/stripUndefined";
import type { ExtendedColumnSort, QueryKeys } from "@hvelv/ui/types/dataTable";

import { dataTableFeatures, type AppFeatures } from "../lib/tableFeatures";

const PAGE_KEY = "page";
const PER_PAGE_KEY = "perPage";
const SORT_KEY = "sort";
const DEBOUNCE_MS = 300;
const THROTTLE_MS = 50;

type DataTableProps<TData extends RowData> = Omit<
  TableOptions<AppFeatures, TData>,
  | "state"
  | "pageCount"
  | "getCoreRowModel"
  | "features"
  | "manualFiltering"
  | "manualPagination"
  | "manualSorting"
> &
  Required<Pick<TableOptions<AppFeatures, TData>, "pageCount">> & {
    initialState?:
      | (Omit<Partial<ReactTableState<AppFeatures>>, "sorting"> & {
          sorting?: ExtendedColumnSort<TData>[] | undefined;
        })
      | undefined;
    queryKeys?: Partial<QueryKeys> | undefined;
    pageParser?: SingleParserBuilder<number> | undefined;
    perPageParser?: SingleParserBuilder<number> | undefined;
    maxPerPage?: number | undefined;
    history?: "push" | "replace" | undefined;
    debounceMs?: number | undefined;
    throttleMs?: number | undefined;
    clearOnDefault?: boolean | undefined;
    manualSorting?: boolean | undefined;
    manualFiltering?: boolean | undefined;
    scroll?: boolean | undefined;
    shallow?: boolean | undefined;
    startTransition?: React.TransitionStartFunction | undefined;
    selectionScopeKey?: string | undefined;
  };

function resolveColumnId(column: {
  id?: string | undefined;
  accessorKey?: unknown;
}): string | null {
  return (
    column.id ??
    (typeof column.accessorKey === "string" ? column.accessorKey : null)
  );
}

export function useDataTable<TData extends RowData>(
  props: DataTableProps<TData>,
) {
  const {
    columns,
    pageCount = -1,
    initialState,
    queryKeys,
    pageParser,
    perPageParser,
    maxPerPage = MAX_PER_PAGE,
    history = "replace",
    debounceMs = DEBOUNCE_MS,
    throttleMs = THROTTLE_MS,
    clearOnDefault = false,
    scroll = false,
    shallow = true,
    startTransition,
    enableRowSelection = true,
    manualSorting = true,
    manualFiltering = true,
    selectionScopeKey,
    ...tableProps
  } = props;
  const pageKey = queryKeys?.page ?? PAGE_KEY;
  const perPageKey = queryKeys?.perPage ?? PER_PAGE_KEY;
  const sortKey = queryKeys?.sort ?? SORT_KEY;

  const queryStateOptions = React.useMemo<
    Omit<UseQueryStateOptions<string>, "parse">
  >(
    () => ({
      history,
      scroll,
      shallow,
      limitUrlUpdates: { method: "throttle", timeMs: throttleMs },
      debounceMs,
      clearOnDefault,
      ...(startTransition !== undefined ? { startTransition } : {}),
    }),
    [
      history,
      scroll,
      shallow,
      throttleMs,
      debounceMs,
      clearOnDefault,
      startTransition,
    ],
  );

  const [rowSelection, setRowSelection] = React.useState<RowSelectionState>(
    initialState?.rowSelection ?? {},
  );
  // Render-phase reset: no committed frame with the previous scope's
  // selection (an effect would leak one phantom render).
  const [prevSelectionScopeKey, setPrevSelectionScopeKey] =
    React.useState(selectionScopeKey);
  if (selectionScopeKey !== prevSelectionScopeKey) {
    setPrevSelectionScopeKey(selectionScopeKey);
    setRowSelection({});
  }
  const [columnVisibility, setColumnVisibility] =
    React.useState<ColumnVisibilityState>(initialState?.columnVisibility ?? {});

  const pageQueryParser = React.useMemo(() => {
    if (pageParser) return pageParser.withOptions(queryStateOptions);
    // Bounded by default: a hand-typed ?page=999999999 must clamp at the
    // parser, not travel to the server (which clamps again via boundedPage).
    return createParser<number>({
      parse: (value) => {
        const parsed = Number.parseInt(value, 10);
        return Number.isFinite(parsed)
          ? Math.max(1, Math.min(10_000, Math.floor(parsed)))
          : null;
      },
      serialize: (value) =>
        String(Math.max(1, Math.min(10_000, Math.floor(value) || 1))),
    })
      .withDefault(1)
      .withOptions(queryStateOptions);
  }, [pageParser, queryStateOptions]);
  const perPageQueryParser = React.useMemo(() => {
    if (perPageParser) return perPageParser.withOptions(queryStateOptions);
    const initialSize = Math.max(1, initialState?.pagination?.pageSize ?? 10);
    const limit = Math.max(maxPerPage, initialSize);
    return createParser<number>({
      parse: (value) => {
        const parsed = Number.parseInt(value, 10);
        return Number.isFinite(parsed) && parsed > 0
          ? Math.min(limit, parsed)
          : initialSize;
      },
      serialize: (value) => String(Math.min(limit, Math.max(1, value))),
    })
      .withDefault(initialSize)
      .withOptions(queryStateOptions);
  }, [
    perPageParser,
    queryStateOptions,
    initialState?.pagination?.pageSize,
    maxPerPage,
  ]);
  const [page, setPage] = useQueryState(pageKey, pageQueryParser);
  const [perPage, setPerPage] = useQueryState(perPageKey, perPageQueryParser);

  // Parser clamps at PAGE_MAX_OFFSET (rows, not pages): clamp the derived
  // page to the offset wall/server pageCount and write the served page back.
  const servedPageCap = React.useMemo(() => {
    const byOffset = Math.max(
      1,
      Math.floor(PAGE_MAX_OFFSET / Math.max(1, perPage ?? 1)),
    );
    return pageCount > 0 ? Math.min(pageCount, byOffset) : byOffset;
  }, [pageCount, perPage]);
  const effectivePage = Math.min(page ?? 1, servedPageCap);

  React.useEffect(() => {
    if (pageCount > 0 && (page ?? 1) > servedPageCap) {
      void setPage(servedPageCap);
    }
  }, [page, pageCount, servedPageCap, setPage]);

  const pagination: PaginationState = React.useMemo(() => {
    return {
      pageIndex: Math.max(0, effectivePage - 1),
      pageSize: Math.max(1, perPage ?? 1),
    };
  }, [effectivePage, perPage]);

  const onPaginationChange = React.useCallback(
    (updaterOrValue: Updater<PaginationState>) => {
      const nextPagination =
        typeof updaterOrValue === "function"
          ? updaterOrValue(pagination)
          : updaterOrValue;
      const pageSizeChanged = nextPagination.pageSize !== pagination.pageSize;
      flushNuqsUpdates(
        setPage(pageSizeChanged ? 1 : nextPagination.pageIndex + 1),
        setPerPage(nextPagination.pageSize),
      );
    },
    [pagination, setPage, setPerPage],
  );

  const columnIds = React.useMemo(() => {
    return new Set(
      columns.flatMap((column) => {
        const id = resolveColumnId(column);
        return id ? [id] : [];
      }),
    );
  }, [columns]);

  const [sorting, setSorting] = useQueryState(
    sortKey,
    getSortingStateParser<TData>(columnIds)
      .withOptions(queryStateOptions)
      .withDefault(initialState?.sorting ?? []),
  );

  const onSortingChange = React.useCallback(
    (updaterOrValue: Updater<SortingState>) => {
      if (typeof updaterOrValue === "function") {
        const newSorting = updaterOrValue(sorting);
        void setSorting(newSorting as ExtendedColumnSort<TData>[]);
      } else {
        void setSorting(updaterOrValue as ExtendedColumnSort<TData>[]);
      }

      if (page !== 1) void setPage(1);
    },
    [sorting, setSorting, page, setPage],
  );

  const filterableColumns = React.useMemo(() => {
    return columns.filter((column) => column.enableColumnFilter);
  }, [columns]);

  const filterParsers = React.useMemo(() => {
    return filterableColumns.reduce<
      Record<string, SingleParser<string> | SingleParser<string[]>>
    >((acc, column) => {
      const variant = column.meta?.variant;
      if (
        column.meta?.options ||
        variant === "range" ||
        variant === "dateRange"
      ) {
        const id = resolveColumnId(column);
        if (!id) return acc;
        acc[id] = createBoundedArrayParser().withOptions(queryStateOptions);
      } else {
        const id = resolveColumnId(column);
        if (!id) return acc;
        acc[id] = parseAsString.withOptions(queryStateOptions);
      }
      return acc;
    }, {});
  }, [filterableColumns, queryStateOptions]);

  const [filterValues, setFilterValues] = useQueryStates(filterParsers);

  // Partial diffs accumulate across the debounce window: a second change
  // within DEBOUNCE_MS must not cancel the first one's URL write.
  const pendingFilterUpdatesRef = React.useRef<
    Record<string, string | string[] | null>
  >({});
  const debouncedSetFilterValues = useDebouncedCallback(() => {
    const values = pendingFilterUpdatesRef.current;
    pendingFilterUpdatesRef.current = {};
    void setFilterValues(values);
  }, debounceMs);

  const initialColumnFilters: ColumnFiltersState = React.useMemo(() => {
    return Object.entries(filterValues).reduce<ColumnFiltersState>(
      (filters, [key, value]) => {
        if (value === null || value === "") return filters;
        if (Array.isArray(value) && value.length === 0) return filters;

        filters.push({
          id: key,
          value: Array.isArray(value) ? value : [value],
        });
        return filters;
      },
      [],
    );
  }, [filterValues]);

  const normalizeColumnFilters = React.useCallback(
    (filters: ColumnFiltersState): ColumnFiltersState =>
      filters.flatMap((filter) => {
        if (
          !filterableColumns.some((col) => resolveColumnId(col) === filter.id)
        ) {
          return [];
        }
        const raw = filter.value as string | string[] | null | undefined;
        const values = Array.isArray(raw)
          ? raw.map(String)
          : raw == null
            ? []
            : [String(raw)];
        if (
          values.length === 0 ||
          values.every((value) => value.trim() === "")
        ) {
          return [];
        }
        return [{ id: filter.id, value: values }];
      }),
    [filterableColumns],
  );

  const [columnFilters, setColumnFilters] =
    React.useState<ColumnFiltersState>(initialColumnFilters);
  const columnFiltersRef = React.useRef(columnFilters);

  const onColumnFiltersChange = React.useCallback(
    (updaterOrValue: Updater<ColumnFiltersState>) => {
      const prev = columnFiltersRef.current;
      const resolved =
        typeof updaterOrValue === "function"
          ? updaterOrValue(prev)
          : updaterOrValue;
      const next = normalizeColumnFilters(resolved);

      const filterUpdates: Record<string, string | string[] | null> = {};
      for (const filter of next) {
        filterUpdates[filter.id] = filter.value as string[];
      }
      const nextFilterIds = new Set(next.map((filter) => filter.id));
      for (const prevFilter of prev) {
        if (!nextFilterIds.has(prevFilter.id)) {
          filterUpdates[prevFilter.id] = null;
        }
      }

      columnFiltersRef.current = next;
      setColumnFilters(next);
      if (page !== 1) void setPage(1);
      pendingFilterUpdatesRef.current = {
        ...pendingFilterUpdatesRef.current,
        ...filterUpdates,
      };
      debouncedSetFilterValues();
    },
    [debouncedSetFilterValues, normalizeColumnFilters, page, setPage],
  );

  React.useEffect(() => {
    const current = columnFiltersRef.current;
    const next = initialColumnFilters;

    const hasDiff =
      current.length !== next.length ||
      current.some((filter, index) => {
        const nextFilter = next[index];
        return (
          !nextFilter ||
          filter.id !== nextFilter.id ||
          JSON.stringify(filter.value) !== JSON.stringify(nextFilter.value)
        );
      });

    if (hasDiff) {
      columnFiltersRef.current = next;
      setColumnFilters(next);
    }
  }, [initialColumnFilters]);

  const initialTableState = React.useMemo(
    () => (initialState ? stripUndefined(initialState) : undefined),
    [initialState],
  );

  const table = useTable({
    features: dataTableFeatures,
    ...tableProps,
    columns,
    ...(initialTableState ? { initialState: initialTableState } : {}),
    pageCount,
    state: {
      pagination,
      sorting,
      columnVisibility,
      rowSelection,
      columnFilters,
    },
    defaultColumn: {
      ...tableProps.defaultColumn,
      enableColumnFilter: false,
    },
    enableRowSelection,
    onRowSelectionChange: setRowSelection,
    onPaginationChange,
    onSortingChange,
    onColumnFiltersChange,
    onColumnVisibilityChange: setColumnVisibility,
    manualPagination: true,
    manualSorting,
    manualFiltering,
    meta: {
      ...tableProps.meta,
      queryKeys: {
        page: pageKey,
        perPage: perPageKey,
        sort: sortKey,
      },
    },
  });

  return React.useMemo(
    () => ({ table, shallow, debounceMs, throttleMs }),
    [table, shallow, debounceMs, throttleMs],
  );
}
