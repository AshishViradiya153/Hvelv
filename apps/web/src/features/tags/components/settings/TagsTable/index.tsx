"use client";

import { useCallback, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import {
  TableActionBar,
  TableActionBarAction,
  TableActionBarSelection,
} from "@hvelv/ui/components/dataTable/actionBar";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { TableToolbar } from "@hvelv/ui/components/dataTable/toolbar";
import { Trash2 } from "@hvelv/ui/components/icons";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";

import { TagsTableEmptyState } from "@/components/common/dataTableEmptyStates";
import { DataTableErrorBanner } from "@/components/common/dataTableStatus";
import {
  TAG_PAGE_KEY,
  TAG_PER_PAGE_KEY,
  TAG_SORT_KEY,
  useTagTable,
} from "@/features/content";
import { useOrg, useOrgIdentity } from "@/features/organization";

import { deleteTagsOptimistic } from "../../../client";
import { useTagFilterNavigation } from "../../../hooks/useTagFilterNavigation";
import { useTagManageActions } from "../../../hooks/useTagManageActions";
import { TagManageDialogsBound } from "../../TagManageDialogsBound";
import { BulkDeleteTagsDialog } from "./dialogs/BulkDeleteTagsDialog";
import { useTagColumns } from "./useTagColumns";

interface TagsTableProps {
  organizationSlug: string;
}

export function TagsTable({ organizationSlug }: TagsTableProps) {
  const { t } = useLingui();
  const { organizationId = "" } = useOrg();
  const { can } = useOrgIdentity();
  const canManage = can("admin");
  const {
    tags,
    pageCount,
    perPage,
    isPending: isTablePending,
    isFetching,
    error,
    refetch,
  } = useTagTable(organizationSlug);
  const [isPending, setIsPending] = useState(false);
  const [isBulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const { selectedTagIds, replaceTagIds } = useTagFilterNavigation();

  const handleTagDeleted = useCallback(
    (tag: { id: string }) => {
      if (selectedTagIds.includes(tag.id)) {
        replaceTagIds(selectedTagIds.filter((id) => id !== tag.id));
      }
    },
    [replaceTagIds, selectedTagIds],
  );

  const tagManage = useTagManageActions({
    organizationSlug,
    organizationId,
    onTagDeleted: handleTagDeleted,
  });
  const { openEdit, openDelete, isPending: isManagePending } = tagManage;
  const busy = isPending || isManagePending;

  const columns = useTagColumns({ busy, openEdit, openDelete, canManage });

  const { table } = useDataTable({
    data: tags,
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
      page: TAG_PAGE_KEY,
      perPage: TAG_PER_PAGE_KEY,
      sort: TAG_SORT_KEY,
    },
  });

  const selectedTagCount = table.getFilteredSelectedRowModel().rows.length;

  const handleBulkDeleteClick = () => {
    const selectedRows = table
      .getFilteredSelectedRowModel()
      .rows.map((row) => row.original);

    if (selectedRows.length === 0) return;

    setBulkDeleteOpen(true);
  };

  const handleBulkDelete = async () => {
    const selectedRows = table
      .getFilteredSelectedRowModel()
      .rows.map((row) => row.original);

    if (selectedRows.length === 0) return;
    if (busy) return;

    const count = selectedRows.length;
    setIsPending(true);
    try {
      const { ok, failedCount, deletedIds } = await deleteTagsOptimistic(
        organizationSlug,
        organizationId,
        selectedRows,
      );
      if (!ok) {
        toast.error(
          t`Failed to delete ${failedCount} tag(s). Please try again.`,
        );
      } else {
        toast.success(t`Successfully deleted ${count} tag(s)`);
      }
      // Cleanup follows the settled successes, partial deletes included:
      // ids that actually deleted leave the active filter even when
      // sibling deletes failed (those tags were restored).
      if (deletedIds.length > 0) {
        const deleted = new Set(deletedIds);
        const remaining = selectedTagIds.filter((id) => !deleted.has(id));
        if (remaining.length !== selectedTagIds.length) {
          replaceTagIds(remaining);
        }
      }
      table.resetRowSelection();
      setBulkDeleteOpen(false);
    } finally {
      setIsPending(false);
    }
  };

  return (
    <>
      {error ? (
        <DataTableErrorBanner
          error={error}
          hasRows={tags.length > 0}
          fallback={t`Tags could not be loaded.`}
          onRetry={() => void refetch()}
        />
      ) : null}
      <DataTable
        table={table}
        aria-busy={isTablePending || isFetching || undefined}
        isLoading={isTablePending}
        skeletonRowCount={perPage}
        emptyState={
          error ? null : (
            <TagsTableEmptyState
              hasActiveFilters={
                table.state.columnFilters.length > 0 ||
                Boolean(table.state.globalFilter)
              }
            />
          )
        }
        actionBar={
          canManage ? (
            <TableActionBar table={table}>
              <TableActionBarSelection table={table} />
              <TableActionBarAction
                variant="outline-destructive"
                size="icon"
                tooltip={t`Delete selected`}
                onClick={handleBulkDeleteClick}
                disabled={busy}
                icon={<Trash2 className="h-4 w-4" />}
              />
            </TableActionBar>
          ) : undefined
        }
      >
        <TableToolbar table={table} disabled={isTablePending} />
        {isTablePending ? (
          <span role="status" className="sr-only">
            {t`Loading tags…`}
          </span>
        ) : null}
      </DataTable>

      <TagManageDialogsBound actions={tagManage} />

      <BulkDeleteTagsDialog
        open={isBulkDeleteOpen}
        onOpenChange={(open) => {
          if (busy) return;
          setBulkDeleteOpen(open);
        }}
        count={selectedTagCount}
        isPending={isPending}
        onConfirm={() => void handleBulkDelete()}
      />
    </>
  );
}
