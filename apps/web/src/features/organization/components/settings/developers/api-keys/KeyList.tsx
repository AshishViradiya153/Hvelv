"use client";

import { useLingui } from "@lingui/react/macro";

import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { TableToolbar } from "@hvelv/ui/components/dataTable/toolbar";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";

import { ApiKeysTableEmptyState } from "@/components/common/dataTableEmptyStates";
import { DataTableErrorBanner } from "@/components/common/dataTableStatus";
import type { ApiKey } from "@/hooks/query/api-keys/useApiKeys";

import { useKeyColumns } from "./useKeyColumns";

interface KeyListProps {
  keys: ApiKey[];
  isPending: boolean;
  error: unknown;
  isFetching?: boolean | undefined;
  onRetry?: (() => void) | undefined;
  onDelete: (key: ApiKey) => void;
  emptyStateAction?: React.ReactNode | undefined;
}

export function KeyList({
  keys,
  isPending,
  error,
  isFetching = false,
  onRetry,
  onDelete,
  emptyStateAction,
}: KeyListProps) {
  const { t } = useLingui();
  const columns = useKeyColumns({ onDelete });

  const { table } = useDataTable({
    data: keys,
    columns,
    // Client dataset: pagination hidden, sort/filter in memory.
    pageCount: -1,
    manualSorting: false,
    manualFiltering: false,
    shallow: false,
    initialState: {
      sorting: [{ id: "createdAt", desc: true }],
      columnPinning: { start: [], end: ["actions"] },
    },
    queryKeys: {
      page: "apiKeysPage",
      perPage: "apiKeysPerPage",
      sort: "apiKeysSort",
    },
  });

  return (
    <>
      {error ? (
        <DataTableErrorBanner
          error={error}
          hasRows={keys.length > 0}
          fallback={t`API keys could not be loaded.`}
          onRetry={onRetry}
        />
      ) : null}
      <DataTable
        table={table}
        aria-busy={isPending || isFetching || undefined}
        isLoading={isPending && keys.length === 0}
        emptyState={
          error ? null : (
            <ApiKeysTableEmptyState
              hasActiveFilters={
                table.state.columnFilters.length > 0 ||
                Boolean(table.state.globalFilter)
              }
              actions={emptyStateAction}
            />
          )
        }
      >
        <TableToolbar table={table} disabled={isPending} />
        {isPending ? (
          <span role="status" className="sr-only">
            {t`Loading API keys…`}
          </span>
        ) : null}
      </DataTable>
    </>
  );
}
