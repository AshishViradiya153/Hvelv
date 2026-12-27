"use client";

import type { ReactNode } from "react";

import { useDataTable } from "@hvelv/ui/hooks/useDataTable";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { AgreementsEmpty } from "@/components/common/dataTableEmptyStates";
import type { Agreement } from "@/features/agreements/hooks/useAgreements";
import type { AgreementsFilters } from "@/features/content";
import type { MemberOption } from "@/features/organization";

import { AgreementsFiltersButton } from "./AgreementsFiltersButton";
import { AgreementsTableShell } from "./AgreementsTableShell";

interface AgreementsTableFrameProps {
  agreements: Agreement[];
  columns: ColumnDef<Agreement>[];
  total: number;
  pageCount: number;
  perPage: number;
  error?: unknown;
  onRetry?: (() => void) | undefined;
  isLoading?: boolean | undefined;
  filters: AgreementsFilters;
  members: MemberOption[];
  queryKeys: { page: string; perPage: string; sort: string };
  pinActionsColumn?: boolean | undefined;
  children?: ReactNode;
}

/** Shared useDataTable + shell wiring for the active/archived agreements
 * tables; dialogs render as children after the table. */
export function AgreementsTableFrame({
  agreements,
  columns,
  total,
  pageCount,
  perPage,
  error,
  onRetry,
  isLoading = false,
  filters,
  members,
  queryKeys,
  pinActionsColumn = false,
  children,
}: AgreementsTableFrameProps) {
  const { table } = useDataTable({
    data: agreements,
    columns,
    pageCount: Math.max(pageCount, 1),
    shallow: false,
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: perPage,
      },
      ...(pinActionsColumn
        ? { columnPinning: { start: [], end: ["actions"] } }
        : {}),
    },
    queryKeys,
  });

  return (
    <>
      <AgreementsTableShell
        table={table}
        count={total > 0 ? total : undefined}
        error={error}
        hasRows={agreements.length > 0}
        onRetry={onRetry}
        isLoading={isLoading}
        perPage={perPage}
        emptyState={<AgreementsEmpty />}
        filtersButton={
          <AgreementsFiltersButton filters={filters} members={members} />
        }
        filterItems={filters.items}
        onClearFilters={filters.clearAll}
      />
      {children}
    </>
  );
}
