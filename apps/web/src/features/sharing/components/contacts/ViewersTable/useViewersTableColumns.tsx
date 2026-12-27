"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import type { TrMsg } from "@hvelv/shared/lib/i18n/msgTr";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { createSelectColumn } from "@hvelv/ui/components/dataTable/selectColumn";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { ViewerCell } from "@/features/analytics";
import type { Viewer } from "@/features/content/server";
import { createContentTagsColumn, useContentTagsColumn } from "@/features/tags";

import { RowActionsCell } from "./RowActionsCell";

type ViewersTagsColumnOptions = ReturnType<typeof useContentTagsColumn<Viewer>>;

export interface ViewersTableColumnsApi {
  organizationSlug: string;
  isArchived: boolean;
  translateMessage: TrMsg;
  contentTagsColumn: ViewersTagsColumnOptions;
  handleArchiveClick: (viewer: Viewer) => void;
  assignViewerTags: (viewer: Viewer) => void;
}

export function useViewersTableColumns(
  api: ViewersTableColumnsApi,
): ColumnDef<Viewer>[] {
  const { t } = useLingui();

  return useMemo<ColumnDef<Viewer>[]>(
    () => [
      createSelectColumn<Viewer>({
        labels: { all: t`Select all`, row: t`Select row` },
      }),
      {
        id: "name",
        accessorKey: "lastViewerName",
        size: 300,
        minSize: 200,
        maxSize: 500,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Name`} />
        ),
        cell: ({ row }) => {
          const viewer = row.original;
          return (
            <ViewerCell
              viewerName={viewer.lastViewerName}
              viewerEmail={viewer.email}
              viewerId={viewer.id}
              organizationSlug={api.organizationSlug}
              isInternal={viewer.isInternal}
              isEmailVerified={viewer.verified}
            />
          );
        },
        enableColumnFilter: true,
        meta: {
          label: t`Name`,
          variant: "text" as const,
          placeholder: t`Search by name or email...`,
        },
      },
      createContentTagsColumn<Viewer>(api.contentTagsColumn),
      {
        id: "lastActivity",
        accessorKey: "lastActivity",
        size: 200,
        minSize: 150,
        maxSize: 250,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Last Activity`} />
        ),
        cell: ({ row }) => {
          const viewer = row.original;
          return viewer.lastActivity ? (
            <FormattedDateTime date={viewer.lastActivity} />
          ) : (
            <span className="text-muted-foreground text-sm">{t`Never`}</span>
          );
        },
        sortFn: (rowA, rowB) => {
          const dateA = rowA.original.lastActivity?.getTime() ?? 0;
          const dateB = rowB.original.lastActivity?.getTime() ?? 0;
          return dateA - dateB;
        },
      },
      {
        id: "views",
        meta: { align: "center" },
        accessorKey: "_count.views",
        size: 150,
        minSize: 100,
        maxSize: 200,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Visits`} />
        ),
        cell: ({ row }) => {
          const viewer = row.original;
          return (
            <span className="text-foreground">{viewer._count.views || 0}</span>
          );
        },
        sortFn: (rowA, rowB) => {
          return rowA.original._count.views - rowB.original._count.views;
        },
      },
      {
        id: "uploads",
        meta: { align: "center" },
        accessorKey: "_count.uploads",
        size: 150,
        minSize: 100,
        maxSize: 200,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Uploads`} />
        ),
        cell: ({ row }) => {
          const count = row.original._count.uploads || 0;
          return (
            <span
              className={
                count > 0 ? "text-foreground" : "text-muted-foreground"
              }
            >
              {count}
            </span>
          );
        },
        sortFn: (rowA, rowB) => {
          return rowA.original._count.uploads - rowB.original._count.uploads;
        },
      },
      {
        id: "actions",
        meta: { align: "right" },
        size: 60,
        minSize: 60,
        maxSize: 60,
        header: () => <span className="sr-only">{t`Actions`}</span>,
        cell: ({ row }) => (
          <RowActionsCell
            viewer={row.original}
            isArchived={api.isArchived}
            translateMessage={api.translateMessage}
            onAssignTags={api.assignViewerTags}
            onArchive={api.handleArchiveClick}
          />
        ),
        enableSorting: false,
        enableHiding: false,
      },
    ],
    [
      api.organizationSlug,
      api.isArchived,
      api.translateMessage,
      api.contentTagsColumn,
      api.handleArchiveClick,
      api.assignViewerTags,
      t,
    ],
  );
}
