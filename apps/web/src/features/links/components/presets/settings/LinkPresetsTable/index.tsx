"use client";

import { useCallback } from "react";
import { useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";

import {
  TableActionBar,
  TableActionBarAction,
  TableActionBarSelection,
} from "@hvelv/ui/components/dataTable/actionBar";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { TableToolbar } from "@hvelv/ui/components/dataTable/toolbar";
import { Trash2 } from "@hvelv/ui/components/icons";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";

import { LinkPresetsEmpty } from "@/components/common/dataTableEmptyStates";
import { DataTableErrorBanner } from "@/components/common/dataTableStatus";
import {
  PRESET_PAGE_KEY,
  PRESET_PER_PAGE_KEY,
  PRESET_SORT_KEY,
  usePresetTable,
} from "@/features/content";
import { useOrg } from "@/features/organization";
import { getPresetAgreementIssues } from "@/lib/actions/linkPreset";
import { actionOutcomeError, readActionError } from "@/lib/api/clientErrors";
import { voidCallback } from "@/lib/utils/voidCallback";

import { DeleteLinkPresetDialog } from "./dialogs/DeleteLinkPresetDialog";
import { DeletePresetsDialog } from "./dialogs/DeletePresetsDialog";
import { useLinkPresetActions } from "./useLinkPresetActions";
import { useLinkPresetColumns } from "./useLinkPresetColumns";

interface LinkPresetsTableProps {
  organizationSlug: string;
}

const EMPTY_SET = new Set<string>();

export function LinkPresetsTable({ organizationSlug }: LinkPresetsTableProps) {
  const { t } = useLingui();
  const { organizationId = "" } = useOrg();
  const {
    linkPresets,
    pageCount,
    perPage,
    isPending,
    isFetching,
    error,
    refetch,
  } = usePresetTable(organizationSlug, true, organizationId || undefined);

  const actions = useLinkPresetActions({ organizationSlug, organizationId });

  const { data: agreementIssueIds = EMPTY_SET } = useQuery({
    queryKey: ["preset-agreement-issues", organizationId],
    enabled: Boolean(organizationId) && !actions.isPending,
    queryFn: async () => {
      const result = await getPresetAgreementIssues({ organizationId });
      const failure = readActionError(result);
      if (failure) throw actionOutcomeError(failure);
      return result;
    },
    staleTime: 60_000,
    select: (result) => new Set(result.data),
  });

  const columns = useLinkPresetColumns({
    organizationSlug,
    isPending: actions.isPending,
    agreementIssueIds,
    handleSetDefault: voidCallback(actions.handleSetDefault),
    handleUnsetDefault: voidCallback(actions.handleUnsetDefault),
    handleDeleteClick: actions.handleDeleteClick,
  });

  const { table } = useDataTable({
    data: linkPresets,
    columns,
    getRowId: (row) => row.id,
    pageCount,
    shallow: false,
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: perPage,
      },
      sorting: [{ id: "createdAt", desc: true }],
      columnPinning: { start: [], end: ["actions"] },
    },
    queryKeys: {
      page: PRESET_PAGE_KEY,
      perPage: PRESET_PER_PAGE_KEY,
      sort: PRESET_SORT_KEY,
    },
  });

  const selectedCount = table.getFilteredSelectedRowModel().rows.length;

  const handleBulkDeleteClick = useCallback(() => {
    actions.handleBulkDeleteClick(table);
  }, [actions, table]);

  return (
    <>
      {error ? (
        <DataTableErrorBanner
          error={error}
          hasRows={linkPresets.length > 0}
          fallback={t`Link presets could not be loaded.`}
          onRetry={() => void refetch()}
        />
      ) : null}
      <DataTable
        table={table}
        aria-busy={isPending || isFetching || undefined}
        isLoading={isPending && linkPresets.length === 0}
        skeletonRowCount={perPage}
        emptyState={
          error ? null : (
            <LinkPresetsEmpty
              hasActiveFilters={
                table.state.columnFilters.length > 0 ||
                Boolean(table.state.globalFilter)
              }
            />
          )
        }
        actionBar={
          selectedCount > 0 ? (
            <TableActionBar table={table}>
              <TableActionBarSelection table={table} />
              <TableActionBarAction
                variant="outline-destructive"
                size="icon"
                tooltip={t`Delete selected link presets`}
                onClick={handleBulkDeleteClick}
                disabled={actions.isPending}
                icon={<Trash2 className="h-4 w-4" />}
              />
            </TableActionBar>
          ) : undefined
        }
      >
        <TableToolbar table={table} disabled={isPending} />
        {isPending ? (
          <span role="status" className="sr-only">
            {t`Loading link presets…`}
          </span>
        ) : null}
      </DataTable>

      <DeleteLinkPresetDialog
        open={actions.isDeleteOpen}
        onOpenChange={(open) => {
          actions.setDeleteOpen(open);
          if (!open) {
            actions.setSelectedLinkPreset(null);
          }
        }}
        presetName={actions.selectedLinkPresetName}
        isPending={actions.isPending}
        onConfirm={() => void actions.handleDelete()}
      />

      <DeletePresetsDialog
        open={actions.isBulkDeleteOpen}
        onOpenChange={actions.setBulkDeleteOpen}
        count={selectedCount}
        isPending={actions.isPending}
        onConfirm={() => void actions.handleBulkDelete(table)}
      />
    </>
  );
}
