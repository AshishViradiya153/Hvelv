"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import {
  File,
  Folder,
  FolderInput,
  Layers,
  Replace,
  Trash2,
} from "@hvelv/ui/components/icons";
import { EditIcon } from "@hvelv/ui/components/icons/EditIcon";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { DocumentTypeIcon } from "@/features/documents";
import type { MyUploadRow, ViewerFolderRow } from "@/features/sharing";
import { documentTypeLabel } from "@/lib/constants/fileTypes";

type FolderRow = {
  kind: "folder";
  name: string;
  updatedAt: string | null;
  folder: ViewerFolderRow;
};

type FileRow = {
  kind: "file";
  name: string;
  updatedAt: string | null;
  file: MyUploadRow;
};

type ContentRow = FolderRow | FileRow;

export function toFolder(folder: ViewerFolderRow): FolderRow {
  return {
    kind: "folder",
    name: folder.name,
    updatedAt: folder.updatedAt,
    folder,
  };
}

export function toFile(file: MyUploadRow): FileRow {
  return {
    kind: "file",
    name: file.name,
    updatedAt: file.updatedAt,
    file,
  };
}

export function rowId(row: ContentRow): string {
  return row.kind === "folder"
    ? `folder-${row.folder.id}`
    : `file-${row.file.documentId}`;
}

export const DEFAULT_SORT = [{ id: "updatedAt", desc: true }] as const;

interface ViewerContentColumnsOptions {
  canReplace: boolean;
  canVersion: boolean;
  canDelete: boolean;
  canMove: boolean;
  compact?: boolean | undefined;
  replacingId: string | null;
  onReplace: (documentId: string, name: string) => void;
  onVersion: (documentId: string, name: string) => void;
  openRename: (row: MyUploadRow) => void;
  onDelete: (row: MyUploadRow) => void;
  onMove: (row: MyUploadRow) => void;
  onOpenFolder: (folderId: string) => void;
  onRenameFolder?: ((folder: ViewerFolderRow) => void) | undefined;
  onDeleteFolder?: ((folder: ViewerFolderRow) => void) | undefined;
  canManageFolders?: boolean | undefined;
}

export function useViewerContentColumns({
  canReplace,
  canVersion,
  canDelete,
  canMove,
  compact = false,
  replacingId,
  onReplace,
  onVersion,
  openRename,
  onDelete,
  onMove,
  onOpenFolder,
  onRenameFolder,
  onDeleteFolder,
  canManageFolders = false,
}: ViewerContentColumnsOptions) {
  const { t } = useLingui();

  return useMemo<ColumnDef<ContentRow>[]>(() => {
    const cols: ColumnDef<ContentRow>[] = [
      {
        id: "name",
        accessorKey: "name",
        size: compact ? 260 : 420,
        minSize: compact ? 140 : 220,
        maxSize: 9999,
        enableSorting: true,
        enableColumnFilter: true,
        meta: {
          label: t`Name`,
          variant: "text",
          placeholder: t`Filter by name...`,
        },
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Name`} />
        ),
        cell: ({ row }) => {
          const item = row.original;
          if (item.kind === "folder") {
            return (
              <button
                type="button"
                onClick={() => onOpenFolder(item.folder.id)}
                className="group flex min-w-0 items-center gap-2 text-left underline-offset-3 hover:underline hover:decoration-dotted"
              >
                <Folder className="h-5 w-5 shrink-0" />
                <ScrollText className="text-sm font-medium sm:text-base">
                  {item.folder.name}
                </ScrollText>
              </button>
            );
          }
          return (
            <div className="flex min-w-0 items-center gap-2">
              <DocumentTypeIcon
                value={item.file.contentType ?? item.file.type}
                className="shrink-0 opacity-60"
                size={20}
              />
              <ScrollText className="text-sm font-medium sm:text-base">
                {item.file.name}
              </ScrollText>
            </div>
          );
        },
      },
      {
        id: "type",
        accessorFn: (row) =>
          row.kind === "folder"
            ? "folder"
            : documentTypeLabel(row.file.type, row.file.contentType),
        size: 110,
        minSize: 90,
        maxSize: 160,
        enableSorting: false,
        enableColumnFilter: false,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Type`} />
        ),
        cell: ({ row }) => {
          const item = row.original;
          const label =
            item.kind === "folder"
              ? t`Folder`
              : documentTypeLabel(item.file.type, item.file.contentType);
          return (
            <span className="text-sm whitespace-nowrap opacity-60">
              {label}
            </span>
          );
        },
      },
      {
        id: "contents",
        size: 140,
        minSize: 120,
        maxSize: 180,
        enableSorting: false,
        enableColumnFilter: false,
        header: ({ column }) => (
          <div className="flex w-full justify-center">
            <TableColumnHeader column={column} label={t`Contents`} />
          </div>
        ),
        cell: ({ row }) => {
          const item = row.original;
          if (item.kind !== "folder") {
            return <span className="text-muted-foreground text-sm">-</span>;
          }
          const folders = item.folder.folderCount;
          const files = item.folder.fileCount;
          return (
            <div className="flex w-full items-center justify-center gap-3 text-sm">
              <span className="flex items-center gap-1.5" title={t`Folders`}>
                <Folder className="text-muted-foreground h-3.5 w-3.5" />
                <span className="text-muted-foreground">{folders}</span>
              </span>
              <span className="flex items-center gap-1.5" title={t`Documents`}>
                <File className="text-muted-foreground h-3.5 w-3.5" />
                <span className="text-muted-foreground">{files}</span>
              </span>
            </div>
          );
        },
      },
      {
        id: "updatedAt",
        accessorKey: "updatedAt",
        size: 150,
        minSize: 130,
        maxSize: 180,
        enableSorting: true,
        enableColumnFilter: false,
        header: ({ column }) => (
          <div className="flex w-full justify-center">
            <TableColumnHeader column={column} label={t`Uploaded`} />
          </div>
        ),
        cell: ({ row }) => {
          const iso = row.original.updatedAt;
          return (
            <div className="flex w-full justify-center">
              {iso ? (
                <FormattedDateTime
                  date={iso}
                  className="text-muted-foreground text-sm"
                />
              ) : (
                <span className="text-muted-foreground text-sm">-</span>
              )}
            </div>
          );
        },
      },
    ];

    cols.push({
      id: "actions",
      meta: { align: "right" },
      size: compact ? 140 : canMove ? 200 : 168,
      minSize: compact ? 116 : canMove ? 168 : 140,
      maxSize: 240,
      enableSorting: false,
      enableColumnFilter: false,
      header: () => <span className="sr-only">{t`Actions`}</span>,
      cell: ({ row }) => {
        const item = row.original;
        if (item.kind === "folder") {
          const folder = item.folder;
          const canManageFolder = canManageFolders && folder.ownedByViewer;
          if (!canManageFolder) return null;
          const folderName = folder.name;
          return (
            <div className="flex w-full items-center justify-end gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                icon={<EditIcon className="h-4 w-4" />}
                onClick={() => onRenameFolder?.(folder)}
                aria-label={t`Rename ${folderName}`}
                tooltip={t`Rename folder`}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                icon={<Trash2 className="h-4 w-4" />}
                onClick={() => onDeleteFolder?.(folder)}
                aria-label={t`Delete ${folderName}`}
                tooltip={t`Delete folder`}
              />
            </div>
          );
        }
        const file = item.file;
        const name = file.name;
        const busy = replacingId === file.documentId;
        const busyTip = t`Wait for the current update to finish`;
        return (
          <div className="flex w-full items-center justify-end gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              icon={<EditIcon className="h-4 w-4" />}
              disabled={busy}
              onClick={() => openRename(file)}
              aria-label={t`Edit name for ${name}`}
              tooltip={t`Edit name`}
              disabledTooltip={busyTip}
            />
            {canMove ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                icon={<FolderInput className="h-4 w-4" />}
                disabled={busy}
                onClick={() => onMove(file)}
                aria-label={t`Move ${name}`}
                tooltip={t`Move to folder`}
                disabledTooltip={busyTip}
              />
            ) : null}
            {canReplace ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                icon={<Replace className="h-4 w-4" />}
                disabled={busy}
                onClick={() => onReplace(file.documentId, file.name)}
                aria-label={t`Replace ${name}`}
                tooltip={t`Replace ${name}`}
                disabledTooltip={busyTip}
              />
            ) : null}
            {canVersion ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                icon={<Layers className="h-4 w-4" />}
                disabled={busy}
                onClick={() => onVersion(file.documentId, file.name)}
                aria-label={t`Add version of ${name}`}
                tooltip={t`Add version of ${name}`}
                disabledTooltip={busyTip}
              />
            ) : null}
            {canDelete ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                icon={<Trash2 className="h-4 w-4" />}
                disabled={busy}
                onClick={() => onDelete(file)}
                aria-label={t`Delete ${name}`}
                tooltip={t`Delete ${name}`}
                disabledTooltip={busyTip}
              />
            ) : null}
          </div>
        );
      },
    });

    return cols;
  }, [
    t,
    canReplace,
    canVersion,
    canDelete,
    canMove,
    compact,
    replacingId,
    onReplace,
    onVersion,
    openRename,
    onDelete,
    onMove,
    onOpenFolder,
    onRenameFolder,
    onDeleteFolder,
    canManageFolders,
  ]);
}
