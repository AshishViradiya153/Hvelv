"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { Badge } from "@hvelv/ui/components/badge";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { FileDown, FileText, RotateCcw } from "@hvelv/ui/components/icons";
import { EditIcon } from "@hvelv/ui/components/icons/EditIcon";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import { NAME_COLUMN_WIDTH } from "@hvelv/ui/lib/dataTable";
import { type ColumnDef } from "@hvelv/ui/types/dataTable";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { RowActionsMenu } from "@/components/common/forms/RowActionsMenu";
import { ViewerCell } from "@/features/analytics";
import { type DocVersion } from "@/features/content/server";
import { formatFileSize } from "@/lib/utils";

interface VersionColumnsOptions {
  canRestore: boolean;
  onDownload: (versionId: string, fileName?: string | null) => void;
  onRename: (version: DocVersion) => void;
  onRestore: (version: DocVersion) => void;
}

export function useVersionColumns({
  canRestore,
  onDownload,
  onRename,
  onRestore,
}: VersionColumnsOptions) {
  const { t } = useLingui();

  return useMemo<ColumnDef<DocVersion>[]>(
    () => [
      {
        id: "versionNumber",
        accessorKey: "versionNumber",
        size: 150,
        minSize: 120,
        maxSize: 200,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Version`} />
        ),
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <FileText className="text-muted-foreground h-4 w-4" />
            <span className="font-medium">v{row.original.versionNumber}</span>
            {row.original.versionName && (
              <span className="text-muted-foreground text-sm">
                ({row.original.versionName})
              </span>
            )}
          </div>
        ),
        enableSorting: true,
      },
      {
        id: "originalFileName",
        accessorKey: "originalFileName",
        size: NAME_COLUMN_WIDTH.size,
        minSize: NAME_COLUMN_WIDTH.minSize,
        maxSize: NAME_COLUMN_WIDTH.maxSize,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`File Name`} />
        ),
        cell: ({ row }) => (
          <div className={NAME_COLUMN_WIDTH.cellClassName}>
            <ScrollText>{row.original.originalFileName || "-"}</ScrollText>
          </div>
        ),
        enableSorting: true,
        enableColumnFilter: true,
        meta: {
          label: t`File Name`,
          variant: "text" as const,
          placeholder: t`Filter by file name`,
        },
      },
      {
        id: "fileSize",
        accessorKey: "fileSize",
        size: 120,
        minSize: 100,
        maxSize: 150,
        meta: { align: "center" },
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Size`} />
        ),
        cell: ({ row }) => {
          const fileSize = row.original.fileSize;
          return (
            <div className="flex w-full justify-center">
              <span className="text-muted-foreground text-sm">
                {fileSize ? formatFileSize(fileSize) : "-"}
              </span>
            </div>
          );
        },
        enableSorting: true,
        sortFn: (rowA, rowB) =>
          (rowA.original.fileSize ?? 0) - (rowB.original.fileSize ?? 0),
      },
      {
        id: "pageCount",
        accessorKey: "pageCount",
        size: 100,
        minSize: 80,
        maxSize: 120,
        meta: { align: "center" },
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Pages`} />
        ),
        cell: ({ row }) => (
          <div className="flex w-full justify-center">
            <span className="text-muted-foreground text-sm">
              {row.original.pageCount ?? "-"}
            </span>
          </div>
        ),
        enableSorting: true,
        sortFn: (rowA, rowB) =>
          (rowA.original.pageCount ?? 0) - (rowB.original.pageCount ?? 0),
      },
      {
        id: "createdAt",
        accessorKey: "createdAt",
        size: 150,
        minSize: 130,
        maxSize: 180,
        meta: { align: "center" },
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Created At`} />
        ),
        cell: ({ row }) => (
          <div className="flex w-full justify-center">
            <FormattedDateTime
              date={row.original.createdAt}
              className="text-muted-foreground text-sm"
              formatOptions={{
                month: "short",
                day: "numeric",
                year: "numeric",
              }}
            />
          </div>
        ),
        enableSorting: true,
      },
      {
        id: "createdBy",
        accessorFn: (row: DocVersion) =>
          row.createdBy.name || row.createdBy.email,
        size: 200,
        minSize: 150,
        maxSize: 250,
        meta: { align: "center" },
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Created By`} />
        ),
        cell: ({ row }) => {
          const createdBy = row.original.createdBy;
          if (!createdBy.name && !createdBy.email) {
            return <ViewerCell align="center" />;
          }
          return (
            <ViewerCell
              viewerName={createdBy.name}
              viewerEmail={createdBy.email}
              image={createdBy.image}
              align="center"
            />
          );
        },
        enableSorting: true,
      },
      {
        id: "isPrimary",
        accessorKey: "isPrimary",
        size: 120,
        minSize: 100,
        maxSize: 150,
        meta: {
          align: "center",
          label: t`Status`,
          variant: "select" as const,
          options: [
            { label: t`Primary`, value: "primary" },
            { label: t`Not Primary`, value: "not-primary" },
          ],
        },
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Status`} />
        ),
        cell: ({ row }) => (
          <div className="flex w-full justify-center">
            {row.original.isPrimary ? (
              <Badge variant="default">{t`Primary`}</Badge>
            ) : (
              <span className="text-muted-foreground text-sm">-</span>
            )}
          </div>
        ),
        enableSorting: true,
        enableColumnFilter: true,
        filterFn: (row, _id, value) => {
          const isPrimary = row.original.isPrimary;
          const values = Array.isArray(value) ? value : [value];
          if (values.includes("primary")) return isPrimary;
          if (values.includes("not-primary")) return !isPrimary;
          return true;
        },
      },
      {
        id: "actions",
        meta: { align: "right" },
        size: 60,
        minSize: 60,
        maxSize: 60,
        header: () => <span className="sr-only">{t`Actions`}</span>,
        cell: ({ row }) => {
          const version = row.original;
          return (
            <div className="flex w-full justify-end">
              <RowActionsMenu
                placeholder={t`Version actions`}
                menuLabel={null}
                stopPropagation={false}
                options={[
                  {
                    value: "rename",
                    label: t`Rename`,
                    icon: <EditIcon className="h-4 w-4" />,
                  },
                  {
                    value: "download",
                    label: t`Download`,
                    icon: <FileDown className="h-4 w-4" />,
                  },
                  ...(canRestore && !version.isPrimary
                    ? [
                        {
                          value: "restore",
                          label: t`Restore`,
                          icon: <RotateCcw className="h-4 w-4" />,
                        },
                      ]
                    : []),
                ]}
                onAction={(action) => {
                  if (!action) return;
                  switch (action) {
                    case "rename":
                      onRename(version);
                      break;
                    case "download":
                      onDownload(version.id, version.originalFileName);
                      break;
                    case "restore":
                      onRestore(version);
                      break;
                    default:
                      break;
                  }
                }}
              />
            </div>
          );
        },
        enableSorting: false,
        enableHiding: false,
      },
    ],
    [canRestore, onDownload, onRename, onRestore, t],
  );
}
