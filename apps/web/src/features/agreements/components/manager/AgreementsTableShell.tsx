"use client";

import type { ReactNode } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import type { RowData } from "@tanstack/react-table";

import { TableSortList } from "@hvelv/ui/components/dataTable/sortList";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { TableToolbar } from "@hvelv/ui/components/dataTable/toolbar";
import type { useDataTable } from "@hvelv/ui/hooks/useDataTable";

import { DataTableErrorBanner } from "@/components/common/dataTableStatus";
import {
  TableActiveFiltersBar,
  type TableActiveFiltersBarProps,
} from "@/components/common/TableActiveFiltersBar";

import { AgreementsTableHeader } from "./AgreementsTableHeader";

interface AgreementsTableShellProps<TData extends RowData> {
  table: ReturnType<typeof useDataTable<TData>>["table"];
  /** Total row count for the header badge; undefined hides it. */
  count: number | undefined;
  error: unknown;
  hasRows: boolean;
  onRetry: (() => void) | undefined;
  isLoading: boolean;
  perPage: number;
  emptyState: ReactNode;
  filtersButton: ReactNode;
  filterItems: TableActiveFiltersBarProps["items"];
  onClearFilters: () => void;
}

/** Shared header/banner/table/toolbar/filters-bar shell for the active
 * and archived agreements tables. */
export function AgreementsTableShell<TData extends RowData>({
  table,
  count,
  error,
  hasRows,
  onRetry,
  isLoading,
  perPage,
  emptyState,
  filtersButton,
  filterItems,
  onClearFilters,
}: AgreementsTableShellProps<TData>) {
  const { t } = useLingui();
  return (
    <>
      <AgreementsTableHeader title={t`Agreements`} count={count} />
      {error ? (
        <DataTableErrorBanner
          error={error}
          hasRows={hasRows}
          fallback={t`Agreements could not be loaded.`}
          onRetry={onRetry}
        />
      ) : null}
      <DataTable
        table={table}
        aria-busy={isLoading || undefined}
        isLoading={isLoading}
        skeletonRowCount={perPage}
        emptyState={error ? null : emptyState}
      >
        <TableToolbar table={table} disabled={isLoading}>
          {filtersButton}
          <TableSortList table={table} align="end" />
        </TableToolbar>
        {isLoading ? (
          <span role="status" className="sr-only">
            <Trans>Loading agreements…</Trans>
          </span>
        ) : null}
      </DataTable>
      <TableActiveFiltersBar
        items={filterItems}
        onClearAll={onClearFilters}
        filtersTooltip={t`Active filters applied to agreements`}
        stackAboveActionBar={false}
      />
    </>
  );
}
