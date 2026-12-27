"use client";

import { useLingui } from "@lingui/react/macro";

import {
  TableActionBar,
  TableActionBarAction,
  TableActionBarSelection,
} from "@hvelv/ui/components/dataTable/actionBar";
import { Archive, ArchiveRestore, Tags } from "@hvelv/ui/components/icons";
import type { Table } from "@hvelv/ui/types/dataTable";

import type { Link } from "@/features/links/hooks/useLinks";

import type { LinksTableActionsApi } from "./useLinksTableActions";
import type { LinksTableBulkArchiveApi } from "./useLinksTableBulkArchive";
import type { LinksTableStateApi } from "./useLinksTableState";

interface LinksTableActionBarProps {
  table: Table<Link>;
  state: LinksTableStateApi;
  actions: LinksTableActionsApi;
  bulkArchive: LinksTableBulkArchiveApi;
  readOnly: boolean;
}

export function ActionBar({
  table,
  state,
  actions,
  bulkArchive,
  readOnly,
}: LinksTableActionBarProps) {
  const { t } = useLingui();
  const { isPending, isArchivedView, assignTagsFlow } = state;
  const { handleBulkAssignTagsClick } = actions;
  const { handleBulkArchive } = bulkArchive;
  return (
    <TableActionBar table={table}>
      <TableActionBarSelection table={table} />
      <TableActionBarAction
        variant="outline"
        size="icon"
        tooltip={t`Assign tags`}
        onClick={() => {
          const selected = table
            .getFilteredSelectedRowModel()
            .rows.map((r) => r.original);
          handleBulkAssignTagsClick(selected);
        }}
        disabled={isPending || assignTagsFlow.isAssignTagsPending || readOnly}
        icon={<Tags className="h-4 w-4" />}
      />
      <TableActionBarAction
        variant="outline-destructive"
        size="icon"
        tooltip={
          isArchivedView
            ? t`Unarchive selected links`
            : t`Archive selected links`
        }
        onClick={() => {
          const selected = table
            .getFilteredSelectedRowModel()
            .rows.map((r) => r.original);
          handleBulkArchive(selected);
        }}
        disabled={isPending || readOnly}
        icon={
          isArchivedView ? (
            <ArchiveRestore className="h-4 w-4" />
          ) : (
            <Archive className="h-4 w-4" />
          )
        }
      />
    </TableActionBar>
  );
}
