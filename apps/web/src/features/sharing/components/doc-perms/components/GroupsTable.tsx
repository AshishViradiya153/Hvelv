"use client";

import { useMemo } from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { ExternalLink } from "@hvelv/ui/components/icons";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { PermsGroupsEmpty } from "@/components/common/dataTableEmptyStates";
import { HoverPrefetchLink as Link } from "@/components/common/HoverPrefetchLink";
import {
  PermViewDownloadToggles,
  type PermissionFlags,
} from "@/features/sharing/components/doc-perms/components/ViewDownloadToggles";
import {
  PERMS_GROUPS_PAGE,
  PERMS_GROUPS_PER_PAGE,
} from "@/features/sharing/shared/permissions/permsParams.ts";
import type { PermsGroupRow } from "@/features/sharing/shared/permissions/permsTypes";
import { roomGroupUrl } from "@/lib/utils/routes/dataroomRoutes";

interface GroupsTableProps {
  groups: PermsGroupRow[];
  pageCount: number;
  perPage: number;
  downloadOnly: boolean;
  savingGroupId: string | null;
  organizationSlug: string;
  selectedDataroomId: string | null;
  className?: string | undefined;
  isLoading?: boolean | undefined;
  isFetching?: boolean | undefined;
  error?: unknown;
  onSaveGroupPermission: (groupId: string, flags: PermissionFlags) => void;
}

export function GroupsTable({
  groups,
  pageCount,
  perPage,
  downloadOnly,
  savingGroupId,
  organizationSlug,
  selectedDataroomId,
  className,
  isLoading = false,
  isFetching = false,
  error,
  onSaveGroupPermission,
}: GroupsTableProps) {
  const { t } = useLingui();

  const columns = useMemo<ColumnDef<PermsGroupRow>[]>(
    () => [
      {
        id: "group",
        accessorKey: "name",
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Group`} />
        ),
        cell: ({ row }) => {
          const group = row.original;
          if (!selectedDataroomId) {
            return <span className="font-medium">{group.name}</span>;
          }
          return (
            <Link
              href={`${roomGroupUrl(
                organizationSlug,
                selectedDataroomId,
                group.id,
              )}?tab=permissions`}
              className="inline-block max-w-full font-medium underline-offset-3 hover:underline hover:decoration-dotted"
            >
              <ScrollText>{group.name}</ScrollText>
            </Link>
          );
        },
        enableSorting: false,
      },
      {
        id: "links",
        meta: { align: "center" },
        accessorKey: "linkCount",
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Links`} />
        ),
        cell: ({ row }) => (
          <span className="text-muted-foreground text-sm">
            {row.original.linkCount}
          </span>
        ),
        enableSorting: false,
      },
      {
        id: "groupPermission",
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Group permission`} />
        ),
        cell: ({ row }) => {
          const group = row.original;
          return (
            <PermViewDownloadToggles
              value={{
                canView: group.stored.canView,
                canDownload: group.stored.canDownload,
              }}
              disabled={savingGroupId === group.id}
              downloadDisabled={downloadOnly}
              onChange={(next) => onSaveGroupPermission(group.id, next)}
            />
          );
        },
        enableSorting: false,
      },
      {
        id: "actions",
        meta: { align: "right" },
        header: () => (
          <span className="sr-only">
            <Trans>Actions</Trans>
          </span>
        ),
        cell: ({ row }) =>
          selectedDataroomId ? (
            <div className="text-right">
              <Link
                href={`${roomGroupUrl(
                  organizationSlug,
                  selectedDataroomId,
                  row.original.id,
                )}?tab=permissions`}
                className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm underline-offset-3 hover:underline hover:decoration-dotted"
              >
                <Trans>All files</Trans>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : null,
        enableSorting: false,
      },
    ],
    [
      downloadOnly,
      onSaveGroupPermission,
      organizationSlug,
      savingGroupId,
      selectedDataroomId,
      t,
    ],
  );

  const { table } = useDataTable({
    data: groups,
    columns,
    pageCount,
    shallow: false,
    initialState: {
      pagination: { pageIndex: 0, pageSize: perPage },
    },
    queryKeys: {
      page: PERMS_GROUPS_PAGE,
      perPage: PERMS_GROUPS_PER_PAGE,
    },
  });

  return (
    <DataTable
      table={table}
      className={className}
      aria-busy={isLoading || isFetching || undefined}
      isLoading={isLoading}
      skeletonRowCount={perPage}
      emptyState={error ? null : <PermsGroupsEmpty />}
    >
      {isLoading ? (
        <span role="status" className="sr-only">
          {t`Loading groups…`}
        </span>
      ) : null}
    </DataTable>
  );
}
