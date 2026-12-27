"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";
import { flexRender, useTable } from "@tanstack/react-table";

import { Button } from "@hvelv/ui/components/button";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { Download, Folder } from "@hvelv/ui/components/icons";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import { TableCell, TableRow } from "@hvelv/ui/components/table";
import { useMediaQuery } from "@hvelv/ui/hooks/useMediaQuery";
import { getCommonPinningStyles } from "@hvelv/ui/lib/dataTable";
import { dataTableFeatures } from "@hvelv/ui/lib/tableFeatures";
import type { ColumnDef, Row } from "@hvelv/ui/types/dataTable";

import { CardMetaDate } from "@/components/common/CardMetaDate";
import type {
  DataroomPreviewDocument,
  DataroomPreviewFolder,
} from "@/features/datarooms/server";
import { DocumentTypeIcon } from "@/features/documents";
import { warmPreviewDocViewer } from "@/features/viewer/components/app/shared/preloadViewerChunk";
import { formatFileSize } from "@/lib/utils/text/format";

const META_COLS_QUERY = "(min-width: 640px)";
const UPDATED_COL_QUERY = "(min-width: 768px)";

export type ViewerContentEntry =
  | { type: "folder"; item: DataroomPreviewFolder }
  | { type: "document"; item: DataroomPreviewDocument };

interface ViewerFolderMeta {
  itemCount: number;
  lastUpdated: Date | undefined;
  canDownload: boolean;
}

interface ViewerDocumentMeta {
  docUpdatedAt: Date;
  docType: string;
  fileSize: number | null;
  canDownload: boolean;
  documentUrl: string;
}

interface ViewerContentTableProps {
  entries: ViewerContentEntry[];
  folderMeta: (folder: DataroomPreviewFolder) => ViewerFolderMeta;
  documentMeta: (doc: DataroomPreviewDocument) => ViewerDocumentMeta;
  onFolderClick: (folderId: string) => void;
  onDocumentClick: (documentUrl: string, doc: DataroomPreviewDocument) => void;
  onFolderDownload: (e: React.MouseEvent, folderId: string) => void;
  onDocumentDownload: (e: React.MouseEvent, documentId: string) => void;
  downloadDisabled?: ((id: string) => boolean) | undefined;
  showLastUpdatedDate?: boolean | undefined;
  folderCountLabel?: ((count: number) => React.ReactNode) | undefined;
  isLoading?: boolean | undefined;
}

function DownloadAction({
  label,
  disabled,
  onClick,
}: {
  label: string;
  disabled: boolean;
  onClick: (e: React.MouseEvent) => void;
}) {
  return (
    <div className="flex w-full justify-end">
      <Button
        variant="ghost"
        size="icon"
        icon={<Download className="h-3.5 w-3.5" />}
        tooltip={label}
        disabled={disabled}
        onClick={onClick}
        className="text-muted-foreground h-7 w-7 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
        aria-label={label}
      />
    </div>
  );
}

function renderRowCells(row: Row<ViewerContentEntry>) {
  return row.getVisibleCells().map((cell) => {
    // Listed explicitly (not spread) so shadcn/no-inline-styles verifies each prop.
    const pinning = getCommonPinningStyles({ column: cell.column });
    return (
      <TableCell
        key={cell.id}
        align={cell.column.columnDef.meta?.align}
        style={{
          background: pinning.background,
          boxShadow: pinning.boxShadow,
          left: pinning.left,
          opacity: pinning.opacity,
          position: pinning.position,
          right: pinning.right,
          width: pinning.width,
          zIndex: pinning.zIndex,
        }}
      >
        {flexRender(cell.column.columnDef.cell, cell.getContext())}
      </TableCell>
    );
  });
}

export function ViewerContentTable({
  entries,
  folderMeta,
  documentMeta,
  onFolderClick,
  onDocumentClick,
  onFolderDownload,
  onDocumentDownload,
  downloadDisabled,
  showLastUpdatedDate = true,
  folderCountLabel,
  isLoading = false,
}: ViewerContentTableProps) {
  const { t } = useLingui();
  const showMetaCols = useMediaQuery(META_COLS_QUERY);
  const showUpdatedCol = useMediaQuery(UPDATED_COL_QUERY);

  const columns = React.useMemo<ColumnDef<ViewerContentEntry>[]>(
    () => [
      {
        id: "name",
        accessorFn: (entry) =>
          entry.type === "folder" ? entry.item.name : entry.item.document.name,
        size: 500,
        minSize: 220,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Name`} />
        ),
        cell: ({ row }) => {
          const entry = row.original;
          if (entry.type === "folder") {
            const { itemCount } = folderMeta(entry.item);
            return (
              <div className="flex min-w-0 items-center gap-2">
                <Folder className="h-5 w-5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm underline-offset-3 group-hover:underline group-hover:decoration-dotted">
                    <ScrollText>{entry.item.name}</ScrollText>
                  </p>
                  <p className="text-muted-foreground truncate text-xs">
                    {folderCountLabel
                      ? folderCountLabel(itemCount)
                      : `${itemCount}`}
                  </p>
                </div>
              </div>
            );
          }
          const { docType } = documentMeta(entry.item);
          return (
            <div className="flex min-w-0 items-center gap-2">
              <DocumentTypeIcon
                value={docType}
                size={20}
                className="shrink-0"
              />
              <p className="min-w-0 text-sm underline-offset-3 group-hover:underline group-hover:decoration-dotted">
                <ScrollText>{entry.item.document.name}</ScrollText>
              </p>
            </div>
          );
        },
        enableSorting: true,
        sortFn: (rowA, rowB) => {
          const a =
            rowA.original.type === "folder"
              ? rowA.original.item.name
              : rowA.original.item.document.name;
          const b =
            rowB.original.type === "folder"
              ? rowB.original.item.name
              : rowB.original.item.document.name;
          return a.localeCompare(b);
        },
      },
      {
        id: "type",
        accessorFn: (entry) =>
          entry.type === "folder" ? "folder" : documentMeta(entry.item).docType,
        size: 120,
        minSize: 90,
        header: ({ column }) => (
          <div className="flex w-full justify-center">
            <TableColumnHeader column={column} label={t`Type`} />
          </div>
        ),
        cell: ({ row }) => {
          const entry = row.original;
          if (entry.type === "folder") {
            return (
              <div className="text-muted-foreground flex justify-center truncate text-sm">
                {t`Folder`}
              </div>
            );
          }
          const { docType } = documentMeta(entry.item);
          return (
            <div className="text-muted-foreground flex justify-center truncate text-sm">
              {docType}
            </div>
          );
        },
        enableSorting: true,
      },
      {
        id: "size",
        accessorFn: (entry) =>
          entry.type === "folder"
            ? -1
            : (documentMeta(entry.item).fileSize ?? -1),
        size: 110,
        minSize: 90,
        header: ({ column }) => (
          <div className="flex w-full justify-center">
            <TableColumnHeader column={column} label={t`Size`} />
          </div>
        ),
        cell: ({ row }) => {
          const entry = row.original;
          if (entry.type === "folder") {
            return (
              <div className="text-muted-foreground flex justify-center text-sm">
                -
              </div>
            );
          }
          const { fileSize } = documentMeta(entry.item);
          return (
            <div className="text-muted-foreground flex justify-center truncate text-sm tabular-nums">
              {fileSize != null ? formatFileSize(fileSize) : "-"}
            </div>
          );
        },
        enableSorting: true,
        sortFn: (rowA, rowB) => {
          const valA =
            rowA.original.type === "folder"
              ? -1
              : (documentMeta(rowA.original.item).fileSize ?? -1);
          const valB =
            rowB.original.type === "folder"
              ? -1
              : (documentMeta(rowB.original.item).fileSize ?? -1);
          return valA - valB;
        },
      },
      ...(showLastUpdatedDate
        ? ([
            {
              id: "updated",
              accessorFn: (entry) =>
                entry.type === "folder"
                  ? (folderMeta(entry.item).lastUpdated?.getTime() ?? 0)
                  : documentMeta(entry.item).docUpdatedAt.getTime(),
              size: 150,
              minSize: 120,
              header: ({ column }) => (
                <div className="flex w-full justify-center">
                  <TableColumnHeader column={column} label={t`Updated`} />
                </div>
              ),
              cell: ({ row }) => {
                const entry = row.original;
                const date =
                  entry.type === "folder"
                    ? folderMeta(entry.item).lastUpdated
                    : documentMeta(entry.item).docUpdatedAt;
                if (!date) return null;
                return (
                  <div className="flex w-full justify-center">
                    <CardMetaDate
                      date={date}
                      className="text-muted-foreground text-sm"
                    />
                  </div>
                );
              },
              enableSorting: true,
            },
          ] as ColumnDef<ViewerContentEntry>[])
        : []),
      {
        id: "actions",
        meta: { align: "right" },
        size: 72,
        header: () => <span className="sr-only">{t`Actions`}</span>,
        cell: ({ row }) => {
          const entry = row.original;
          if (entry.type === "folder") {
            const { canDownload } = folderMeta(entry.item);
            if (!canDownload) return null;
            return (
              <DownloadAction
                label={t`Download folder`}
                disabled={downloadDisabled?.(entry.item.id) ?? false}
                onClick={(e) => onFolderDownload(e, entry.item.id)}
              />
            );
          }
          const { canDownload } = documentMeta(entry.item);
          if (!canDownload) return null;
          return (
            <DownloadAction
              label={t`Download`}
              disabled={downloadDisabled?.(entry.item.document.id) ?? false}
              onClick={(e) => onDocumentDownload(e, entry.item.document.id)}
            />
          );
        },
        enableSorting: false,
        enableHiding: false,
      },
    ],
    [
      documentMeta,
      downloadDisabled,
      folderCountLabel,
      folderMeta,
      onDocumentDownload,
      onFolderDownload,
      showLastUpdatedDate,
      t,
    ],
  );

  const table = useTable({
    features: dataTableFeatures,
    data: entries,
    columns,
    enableRowSelection: false,
    getRowId: (entry) => entry.item.id,
    state: {
      columnVisibility: {
        type: showMetaCols,
        size: showMetaCols,
        updated: showUpdatedCol,
      },
    },
    initialState: {
      columnPinning: { start: [], end: ["actions"] },
    },
  });

  return (
    <DataTable
      table={table}
      hidePagination
      isLoading={isLoading}
      renderCustomRow={(row) => {
        const entry = row.original;
        if (entry.type === "folder") {
          const folder = entry.item;
          return (
            <TableRow
              key={row.id}
              tabIndex={0}
              role="button"
              aria-label={folder.name}
              onClick={() => onFolderClick(folder.id)}
              onKeyDown={(e) => {
                if (e.target !== e.currentTarget) return;
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onFolderClick(folder.id);
                }
              }}
              className="group cursor-pointer"
            >
              {renderRowCells(row)}
            </TableRow>
          );
        }
        const doc = entry.item;
        const { documentUrl } = documentMeta(doc);
        const open = () => onDocumentClick(documentUrl, doc);
        return (
          <TableRow
            key={row.id}
            tabIndex={0}
            role="button"
            aria-label={doc.document.name}
            onClick={open}
            onKeyDown={(e) => {
              if (e.target !== e.currentTarget) return;
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                open();
              }
            }}
            onPointerEnter={() => warmPreviewDocViewer(doc)}
            className="group cursor-pointer"
          >
            {renderRowCells(row)}
          </TableRow>
        );
      }}
    >
      {isLoading ? (
        <span role="status" className="sr-only">
          {t`Loading content…`}
        </span>
      ) : null}
    </DataTable>
  );
}
