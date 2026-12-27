"use client";

import * as React from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { TableSectionHeader } from "@hvelv/ui/components/dataTable/sectionHeader";
import { TableSortList } from "@hvelv/ui/components/dataTable/sortList";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { TableToolbar } from "@hvelv/ui/components/dataTable/toolbar";
import { FolderPlus, RefreshCw, Upload } from "@hvelv/ui/components/icons";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";
import { useIsMobile } from "@hvelv/ui/hooks/useMobile";

import { DataTableErrorBanner } from "@/components/common/dataTableStatus";
import type { MoveToFolderCreateResult } from "@/features/folders";
import { formatOrgDisplayName } from "@/features/organization";
import {
  useFileRequestMessages,
  VIEWER_UPLOADS_PER_PAGE,
  type MyUploadRow,
  type MyUploadsTableQuery,
  type ViewerFolderRow,
} from "@/features/sharing";
import { buildUploadBreadcrumbs } from "@/features/viewer/components/app/chrome/shell/header/buildUploadBreadcrumbs";
import { ViewerCrumbRow } from "@/features/viewer/components/app/chrome/shell/header/ViewerCrumbRow";

import { Dialogs } from "./Dialogs";
import { MyUploadsEmpty } from "./MyUploadsEmpty";
import { useCollectMyUploadsPanel } from "./useCollectMyUploadsPanel";
import {
  DEFAULT_SORT,
  rowId,
  toFile,
  toFolder,
  useViewerContentColumns,
} from "./useViewerContentColumns";
import { ViewerCreateFolderDialog } from "./ViewerCreateFolderDialog";

export type ViewerFolderScope = string;

type PanelProps = {
  linkId: string;
  organizationName?: string | null | undefined;
  description?: string | null | undefined;
  isDataroom?: boolean | undefined;
  canReplace: boolean;
  canVersion: boolean;
  canDelete: boolean;
  uploads: MyUploadRow[];
  pageFolders?: ViewerFolderRow[] | undefined;
  pageCount?: number | undefined;
  loading: boolean;
  isPending?: boolean | undefined;
  onRefresh: () => void;
  onReplace: (documentId: string, name: string) => void;
  onVersion: (documentId: string, name: string) => void;
  onDeleted?: ((documentId: string) => void) | undefined;
  replacingId: string | null;
  onUpload: () => void;
  uploadLoading?: boolean | undefined;
  currentFolderId: ViewerFolderScope;
  onFolderChange: (folderId: ViewerFolderScope) => void;
  folders?: ViewerFolderRow[] | undefined;
  foldersLoading?: boolean | undefined;
  foldersError?: boolean | undefined;
  allowFolderUpload?: boolean | undefined;
  showFolderBreadcrumb?: boolean | undefined;
  onCreateFolder?:
    ((name: string) => Promise<boolean> | boolean | void) | undefined;
  /** Folder creation inside the move picker; gated by `allowFolderUpload`. */
  onCreateFolderForMove?:
    | ((
        name: string,
        parentId: string | null,
      ) => Promise<MoveToFolderCreateResult>)
    | undefined;
  creatingFolder?: boolean | undefined;
  onQueryChange: (query: MyUploadsTableQuery) => void;
  postUploadSignal?: number | undefined;
  error?: unknown;
  onRetry?: (() => void) | undefined;
};

function toTableQuery(table: {
  state: {
    pagination: { pageIndex: number; pageSize: number };
    sorting: { id: string; desc?: boolean | undefined }[];
    columnFilters: { id: string; value: unknown }[];
  };
}): MyUploadsTableQuery {
  const state = table.state;
  const nameFilter = state.columnFilters.find((f) => f.id === "name");
  const nameQuery =
    typeof nameFilter?.value === "string" ? nameFilter.value : "";
  const sorting = state.sorting[0];
  let sort: MyUploadsTableQuery["sort"] = "recent";
  let dir: MyUploadsTableQuery["dir"] = "desc";
  if (sorting) {
    if (sorting.id === "name") {
      sort = "name";
      dir = sorting.desc ? "desc" : "asc";
    } else {
      sort = "recent";
      dir = sorting.desc ? "desc" : "asc";
    }
  }
  return {
    page: state.pagination.pageIndex + 1,
    perPage: state.pagination.pageSize,
    q: nameQuery,
    sort,
    dir,
  };
}

export function CollectMyUploadsPanel({
  linkId,
  organizationName = null,
  description = null,
  isDataroom = false,
  canReplace,
  canVersion,
  canDelete,
  uploads,
  pageFolders = [],
  pageCount = 1,
  loading,
  isPending = false,
  onRefresh,
  onReplace,
  onVersion,
  onDeleted,
  replacingId,
  onUpload,
  uploadLoading,
  currentFolderId,
  onFolderChange,
  folders = [],
  foldersLoading = false,
  foldersError = false,
  allowFolderUpload = false,
  showFolderBreadcrumb = true,
  onCreateFolder,
  onCreateFolderForMove,
  creatingFolder = false,
  onQueryChange,
  postUploadSignal = 0,
  error,
  onRetry,
}: PanelProps) {
  const { t } = useLingui();
  const fileRequestMessages = useFileRequestMessages();
  const isMobile = useIsMobile();

  const data = React.useMemo(
    () => [...pageFolders.map(toFolder), ...uploads.map(toFile)],
    [pageFolders, uploads],
  );

  const {
    deleteTarget,
    renameTarget,
    renameDraft,
    deleting,
    renaming,
    openRename,
    setDeleteTarget,
    setRenameTarget,
    setRenameDraft,
    confirmDelete,
    confirmRename,
    moveTarget,
    openMove,
    setMoveTarget,
    confirmMove,
    folderRenameTarget,
    folderRenameDraft,
    folderRenaming,
    openFolderRename,
    setFolderRenameTarget,
    setFolderRenameDraft,
    confirmFolderRename,
    folderDeleteTarget,
    folderDeleting,
    setFolderDeleteTarget,
    confirmFolderDelete,
  } = useCollectMyUploadsPanel({
    linkId,
    onDeleted,
    onRefresh,
  });

  const openFolder = React.useCallback(
    (folderId: string) => onFolderChange(folderId),
    [onFolderChange],
  );

  const columns = useViewerContentColumns({
    canReplace,
    canVersion,
    canDelete,
    canMove: allowFolderUpload,
    compact: isMobile,
    replacingId,
    onReplace,
    onVersion,
    openRename,
    onDelete: setDeleteTarget,
    onMove: openMove,
    onOpenFolder: openFolder,
    onRenameFolder: openFolderRename,
    onDeleteFolder: setFolderDeleteTarget,
    canManageFolders: allowFolderUpload,
  });

  const showSkeleton = isPending;

  const { table } = useDataTable({
    data,
    columns,
    pageCount,
    shallow: true,
    getRowId: rowId,
    enableRowSelection: false,
    queryKeys: {
      page: "muPage",
      perPage: "muPerPage",
      sort: "muSort",
    },
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: VIEWER_UPLOADS_PER_PAGE,
      },
      sorting: [...DEFAULT_SORT],
      columnPinning: {
        start: [],
        end: ["actions"],
      },
    },
  });

  const applyColumnVisibility = React.useEffectEvent((mobile: boolean) => {
    table.setColumnVisibility({
      type: !mobile,
      contents: !mobile,
      updatedAt: !mobile,
    });
  });

  React.useEffect(() => {
    applyColumnVisibility(isMobile);
  }, [isMobile]);

  const pagination = table.state.pagination;
  const sorting = table.state.sorting;
  const columnFilters = table.state.columnFilters;
  const lastSentRef = React.useRef<string>("");
  React.useEffect(() => {
    const query = toTableQuery(table);
    const key = JSON.stringify(query);
    if (key !== lastSentRef.current) {
      lastSentRef.current = key;
      onQueryChange(query);
    }
  }, [
    pagination.pageIndex,
    pagination.pageSize,
    sorting,
    columnFilters,
    onQueryChange,
    table,
  ]);

  const folderScopeRef = React.useRef(currentFolderId);
  React.useEffect(() => {
    if (folderScopeRef.current === currentFolderId) return;
    folderScopeRef.current = currentFolderId;
    table.setPageIndex(0);
  }, [currentFolderId, table]);

  const nameFilterValue = table.getColumn("name")?.getFilterValue() as string;
  const sortingKey = JSON.stringify(table.state.sorting);
  const firstRenderRef = React.useRef(true);
  React.useEffect(() => {
    if (firstRenderRef.current) {
      firstRenderRef.current = false;
      return;
    }
    table.setPageIndex(0);
  }, [nameFilterValue, sortingKey, table]);

  // After an upload batch: first page + clear search so new files show.
  const signalRef = React.useRef(postUploadSignal);
  React.useEffect(() => {
    if (signalRef.current === postUploadSignal) return;
    signalRef.current = postUploadSignal;
    table.setPageIndex(0);
    table.getColumn("name")?.setFilterValue("");
  }, [postUploadSignal, table]);

  // Deleting the last row on page N>1 steps back after success (not on open).
  const handleConfirmDelete = React.useCallback(async () => {
    const pageIndex = table.state.pagination.pageIndex;
    const shouldStepBack = data.length <= 1 && pageIndex > 0;
    const ok = await confirmDelete();
    if (ok && shouldStepBack) {
      table.setPageIndex(pageIndex - 1);
    }
  }, [confirmDelete, data.length, table]);

  const [folderDialogOpen, setFolderDialogOpen] = React.useState(false);

  const currentFolder: ViewerFolderRow | null =
    currentFolderId !== "root"
      ? (folders.find((f) => f.id === currentFolderId) ?? null)
      : null;

  const breadcrumbs = React.useMemo(
    () => buildUploadBreadcrumbs(currentFolderId, folders, currentFolder),
    [currentFolderId, folders, currentFolder],
  );

  const handleConfirmFolderDelete = React.useCallback(async () => {
    const deletedId = folderDeleteTarget?.id;
    const pageIndex = table.state.pagination.pageIndex;
    const shouldStepBack = data.length <= 1 && pageIndex > 0;
    const ok = await confirmFolderDelete();
    if (ok && deletedId && currentFolderId === deletedId) {
      onFolderChange("root");
    } else if (ok && shouldStepBack) {
      table.setPageIndex(pageIndex - 1);
    }
    return ok;
  }, [
    confirmFolderDelete,
    folderDeleteTarget,
    currentFolderId,
    onFolderChange,
    data.length,
    table,
  ]);

  const trimmedDescription = description?.trim() || null;
  const requesterName = formatOrgDisplayName(organizationName);
  const scopeNote = requesterName ? (
    allowFolderUpload ? (
      <Trans>
        Files and folders you upload with this email are visible here. Only{" "}
        {requesterName} can access them.
      </Trans>
    ) : (
      <Trans>
        Files you upload with this email are visible here. Only {requesterName}{" "}
        can access them.
      </Trans>
    )
  ) : allowFolderUpload ? (
    isDataroom ? (
      <Trans>
        Files and folders you uploaded with this email on this data room.
      </Trans>
    ) : (
      <Trans>
        Files and folders you uploaded with this email on this collect link.
      </Trans>
    )
  ) : isDataroom ? (
    <Trans>Files you uploaded with this email on this data room.</Trans>
  ) : (
    <Trans>Files you uploaded with this email on this collect link.</Trans>
  );

  const folderCrumb =
    allowFolderUpload && showFolderBreadcrumb ? (
      <ViewerCrumbRow
        breadcrumbs={breadcrumbs}
        navigateToFolder={(id) => onFolderChange(id ?? "root")}
      />
    ) : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      {folderCrumb}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <TableSectionHeader
            icon={Upload}
            title={t`Your uploads`}
            className="mb-0"
          />
          <div className="mt-2 min-w-0">
            {trimmedDescription ? (
              <>
                <p className="text-foreground max-w-prose text-sm text-balance">
                  {trimmedDescription}
                </p>
                <p className="text-muted-foreground mt-2 text-xs">
                  {scopeNote}
                </p>
              </>
            ) : (
              <p className="text-muted-foreground text-xs">{scopeNote}</p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            loading={loading}
            onClick={onRefresh}
            icon={<RefreshCw className="h-4 w-4" />}
            tooltip={t`Refresh`}
          />
          {allowFolderUpload ? (
            <Button
              type="button"
              variant="outline"
              size={isMobile ? "icon" : "sm"}
              onClick={() => setFolderDialogOpen(true)}
              icon={<FolderPlus className="h-4 w-4" />}
              text={isMobile ? undefined : t`New folder`}
              tooltip={t`Create folder`}
            />
          ) : null}
          <Button
            type="button"
            variant="default"
            size={isMobile ? "icon" : "sm"}
            onClick={onUpload}
            disabled={uploadLoading}
            loading={uploadLoading}
            icon={<Upload className="h-4 w-4" />}
            text={isMobile ? undefined : fileRequestMessages.upload}
          />
        </div>
      </div>

      {error ? (
        <DataTableErrorBanner
          error={error}
          hasRows={uploads.length > 0}
          fallback={t`Uploads could not be loaded.`}
          onRetry={onRetry}
        />
      ) : null}
      <DataTable
        table={table}
        aria-busy={showSkeleton || loading || undefined}
        isLoading={showSkeleton}
        skeletonRowCount={4}
        emptyState={
          error ? null : (
            <MyUploadsEmpty
              onUpload={onUpload}
              uploadLoading={uploadLoading}
              query={nameFilterValue}
              onClearQuery={() => table.getColumn("name")?.setFilterValue("")}
              allowFolderUpload={allowFolderUpload}
              onNewFolder={() => setFolderDialogOpen(true)}
              folderName={currentFolder?.name ?? null}
              isInFolder={currentFolderId !== "root"}
              organizationName={organizationName}
            />
          )
        }
      >
        <TableToolbar table={table} disabled={showSkeleton}>
          <TableSortList table={table} align="end" disabled={showSkeleton} />
        </TableToolbar>
        {showSkeleton ? (
          <span role="status" className="sr-only">
            {t`Loading uploads…`}
          </span>
        ) : null}
      </DataTable>

      {allowFolderUpload && onCreateFolder ? (
        <ViewerCreateFolderDialog
          open={folderDialogOpen}
          onOpenChange={setFolderDialogOpen}
          onCreateFolder={onCreateFolder}
          creatingFolder={creatingFolder}
          currentFolderName={currentFolder?.name ?? null}
        />
      ) : null}

      <Dialogs
        deleteTarget={deleteTarget}
        renameTarget={renameTarget}
        renameDraft={renameDraft}
        deleting={deleting}
        renaming={renaming}
        setDeleteTarget={setDeleteTarget}
        setRenameTarget={setRenameTarget}
        setRenameDraft={setRenameDraft}
        confirmDelete={handleConfirmDelete}
        confirmRename={confirmRename}
        moveTarget={moveTarget}
        moveFolders={folders}
        moveFoldersLoading={foldersLoading}
        moveFoldersError={foldersError}
        setMoveTarget={setMoveTarget}
        confirmMove={confirmMove}
        onCreateFolderForMove={
          allowFolderUpload ? onCreateFolderForMove : undefined
        }
        folderRenameTarget={folderRenameTarget}
        folderRenameDraft={folderRenameDraft}
        folderRenaming={folderRenaming}
        setFolderRenameTarget={setFolderRenameTarget}
        setFolderRenameDraft={setFolderRenameDraft}
        confirmFolderRename={confirmFolderRename}
        folderDeleteTarget={folderDeleteTarget}
        folderDeleting={folderDeleting}
        setFolderDeleteTarget={setFolderDeleteTarget}
        confirmFolderDelete={handleConfirmFolderDelete}
      />
    </div>
  );
}
