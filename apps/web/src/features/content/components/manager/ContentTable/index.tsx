"use client";

import { useCallback, useEffect, useMemo, useRef, type ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";

import { NUQS_OPTIONS } from "@hvelv/shared/lib/nuqs";
import {
  clearMoveSelection,
  setMoveDocumentSelection,
  setMoveFolderSelection,
  type MoveEntry,
} from "@hvelv/ui/components/dataTable/contentMoveDnd";
import { TableSortList } from "@hvelv/ui/components/dataTable/sortList";
import { TableToolbar } from "@hvelv/ui/components/dataTable/toolbar";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import { TableActiveFiltersBar } from "@/components/common/TableActiveFiltersBar";
import { useContentFilters } from "@/features/content/hooks/filters/content/useContentFilters";
import { useListParams } from "@/features/content/hooks/useListParams";
import type { ContentNodeRow } from "@/features/content/server/queries/shared/contentNodes";
import { subscribeContentMoveSuccess } from "@/features/content/shared/folder/index.ts";
import { resolveContentScope } from "@/features/content/shared/folder/scope.ts";
import { defaultListSortFor } from "@/features/content/shared/tables/params/listSort.ts";
import { requestSectionRename } from "@/features/content/shared/tables/params/sectionIntent.ts";
import {
  contentPerPageParser,
  listPageParser,
} from "@/features/content/shared/tables/params/tableNuqs.ts";
import { useOptionalRoomReadOnly, useRooms } from "@/features/datarooms";
import {
  DocumentsDialogs,
  useDocumentsTable,
  type DocumentsTableRow,
} from "@/features/documents";
import { useFolderRowActions, useMoveEnabled } from "@/features/folders";
import { useMemberOptions } from "@/features/organization";
import {
  useContentTagsColumn,
  useTagFilterNavigation,
  useTagOptions,
} from "@/features/tags";
import { useOpenFolderId } from "@/hooks/layout/useOpenFolderId";
import type { ContentFilter } from "@/lib/constants";
import type { ContentCtx } from "@/lib/constants/content";
import { getTableQueryKeys } from "@/lib/constants/tableQueryKeys";

import { ContentFiltersButton } from "../ContentFiltersButton";
import { Body } from "./Body";
import { ContentActionBar } from "./ContentActionBar";
import { ContentRowContextMenu } from "./ContentRowContextMenu";
import { fetchAllContentRows } from "./fetchAllContentRows";
import {
  splitContentRows,
  useContentBulkActions,
} from "./hooks/useContentBulkActions";
import { useContentInlineReorder } from "./hooks/useContentInlineReorder";
import {
  toDocumentItem,
  toFolderItem,
  useContentTableColumns,
  type ContentTableRow,
} from "./hooks/useContentTableColumns";
import { TrashConfirmDialog } from "./trash/TrashConfirmDialog";
import { TrashToolbarActions } from "./trash/TrashToolbarActions";
import { useTrashActions } from "./trash/useTrashActions";

interface ContentTableProps {
  items: ContentNodeRow[];
  total: number;
  pageCount: number;
  perPage: number;
  organizationSlug: string;
  organizationId: string;
  activeFilter: ContentFilter;
  space?: "library" | "personal" | undefined;
  context?: ContentCtx | undefined;
  selectionScopeKey?: string | null | undefined;
  isLoading?: boolean | undefined;
  isFetching?: boolean | undefined;
  skeletonRowCount?: number | undefined;
  emptyState?: ReactNode | undefined;
}

export function ContentTable({
  items,
  total,
  pageCount,
  perPage,
  organizationSlug,
  organizationId,
  activeFilter,
  space = "library",
  context,
  selectionScopeKey,
  isLoading = false,
  isFetching = false,
  skeletonRowCount = 20,
  emptyState,
}: ContentTableProps) {
  const { t } = useLingui();
  const isDataroom = context?.type === "dataroom";
  const isPersonal = space === "personal";
  const dataroomId = isDataroom ? context.dataroomId : undefined;
  const canContentMove = useMoveEnabled();
  const listParams = useListParams({
    listScope: isDataroom ? "dataroom" : isPersonal ? "personal" : "library",
  });
  const { selectedTagIds } = useTagFilterNavigation();

  const {
    canReorder,
    displayItems,
    handleSortableMove,
    isSaving: isReorderSaving,
    reorderLabel,
  } = useContentInlineReorder({
    items,
    organizationSlug,
    organizationId,
    dataRoomId: dataroomId,
    isDataroom: !!isDataroom,
    activeFilter,
    listParams,
    tagIds: selectedTagIds,
  });

  const currentFolderId = useOpenFolderId();

  const resetRowSelectionRef = useRef<() => void>(() => {});
  const resetSelection = useCallback(() => {
    resetRowSelectionRef.current();
  }, []);

  // Whole-trash actions ignore list filters: folder + deleted only.
  const trashBaseQuery = useMemo(
    () => ({
      activeFilter: "deleted" as const,
      folderId: currentFolderId,
      tagIds: [] as string[],
      page: 1,
      perPage: 10,
      include: "nodes,tags",
    }),
    [currentFolderId],
  );
  const fetchTrashRows = useCallback(
    (signal?: AbortSignal) =>
      fetchAllContentRows({
        organizationSlug,
        dataroomId,
        space: isPersonal ? "personal" : "library",
        baseQuery: trashBaseQuery,
        signal,
      }),
    [organizationSlug, dataroomId, isPersonal, trashBaseQuery],
  );

  const documentsTable = useDocumentsTable({
    documentsPerPage: perPage,
    organizationSlug,
    organizationId,
    activeFilter,
    space,
    context,
    documentsTotal: total,
    resetSelection,
  });

  const roomReadOnly = useOptionalRoomReadOnly();
  const rowActions = useFolderRowActions({
    organizationSlug,
    organizationId,
    activeFilter,
    isDataroom: !!isDataroom,
    dataroomId,
    space,
    readOnly: roomReadOnly,
    assignTagsFlow: documentsTable.assignTagsFlow,
    onClearSelection: resetSelection,
    onCreateLink: dataroomId
      ? () => documentsTable.openShare({ dataRoomId: dataroomId })
      : undefined,
  });

  const scope = useMemo(
    () =>
      resolveContentScope({
        organizationId,
        organizationSlug,
        isDataroom: !!isDataroom,
        dataroomId,
        space,
        activeFilter,
      }),
    [
      organizationId,
      organizationSlug,
      isDataroom,
      dataroomId,
      space,
      activeFilter,
    ],
  );

  const tagOptions = useTagOptions(organizationSlug, organizationId);
  const { members, truncated: membersTruncated } = useMemberOptions({
    organizationSlug,
    organizationId,
    all: true,
  });
  const { datarooms } = useRooms({
    organizationSlug,
    organizationId,
    enabled: !isDataroom,
  });
  const filters = useContentFilters({
    tagOptions,
    members,
    datarooms: !isDataroom ? datarooms : undefined,
    showLibraryFilter: !!isDataroom,
  });

  const assignFolderTags = rowActions.handleAssignTags;
  const assignDocumentTags = documentsTable.handleDocAssignTags;
  const handleAssignTags = useCallback(
    (row: ContentTableRow) => {
      if (row.kind === "folder") {
        assignFolderTags(toFolderItem(row, !!isDataroom));
      } else if (row.kind === "document") {
        assignDocumentTags(toDocumentItem(row, !!isDataroom));
      }
    },
    [assignDocumentTags, assignFolderTags, isDataroom],
  );

  const contentTagsColumn = useContentTagsColumn<ContentTableRow>(
    filters.tag.options,
    filters.tag.selectedIds,
    filters.tag.toggle,
    t`Tags`,
    true,
    activeFilter === "deleted" ? undefined : handleAssignTags,
  );

  const {
    documentActions,
    handleDocAssignTags,
    startRoomTransfer,
    canPermanentDeleteInTrash,
    hasTrashRecovery,
    hasDatarooms,
    translateMessage,
    setRenameDocument,
    setPreviewDoc,
    openShare,
    setAddVersionTarget,
    isDataroom: documentsTableIsDataroom,
  } = documentsTable;

  const columnsApi = useMemo(
    () => ({
      organizationSlug,
      activeFilter,
      space,
      context,
      isDataroom: documentsTableIsDataroom,
      setRenameDocument,
      setPreviewDoc,
      readOnly: roomReadOnly,
      onCreateLink: (document: DocumentsTableRow) => {
        openShare(
          isDataroom && dataroomId
            ? { dataRoomId: dataroomId, documentType: document.type }
            : {
                documentId: document.id,
                documentType: document.type,
                downloadOnly: document.downloadOnly,
              },
        );
      },
      onAddVersion: (document: DocumentsTableRow) => {
        setAddVersionTarget({
          id: document.id,
          documentType: document.type,
          documentContentType: document.contentType,
          isAgreement:
            "isAgreement" in document ? document.isAgreement : undefined,
        });
      },
      documentActions,
      handleDocAssignTags,
      startRoomTransfer,
      canPermanentDeleteInTrash,
      hasTrashRecovery,
      hasDatarooms,
      translateMessage,
      createSection: rowActions.createSection,
    }),
    [
      organizationSlug,
      activeFilter,
      space,
      context,
      isDataroom,
      documentsTableIsDataroom,
      setRenameDocument,
      setPreviewDoc,
      documentActions,
      handleDocAssignTags,
      startRoomTransfer,
      canPermanentDeleteInTrash,
      hasTrashRecovery,
      hasDatarooms,
      translateMessage,
      openShare,
      setAddVersionTarget,
      dataroomId,
      roomReadOnly,
      rowActions.createSection,
    ],
  );

  const columns = useContentTableColumns({
    organizationSlug,
    activeFilter,
    isDataroom: !!isDataroom,
    dataroomId,
    space,
    disableActions: false,
    rowActions,
    documentsApi: columnsApi,
    contentTagsColumn,
    canReorder: isPersonal ? false : canReorder,
    reorderLabel,
  });

  const { table } = useDataTable({
    data: displayItems,
    columns,
    pageCount,
    ...NUQS_OPTIONS,
    initialState: {
      pagination: { pageIndex: 0, pageSize: perPage },
      sorting: [...defaultListSortFor(isDataroom ? "dataroom" : "library")],
      columnVisibility: { addedBy: false, createdAt: false },
      columnPinning: { start: [], end: ["actions"] },
    },
    queryKeys: getTableQueryKeys("content"),
    pageParser: listPageParser,
    perPageParser: contentPerPageParser,
    getRowId: (originalRow) => originalRow.nodeId,
    // Same canonical scope as the data key; scope changes clear selection.
    selectionScopeKey: selectionScopeKey ?? undefined,
  });

  useEffect(() => {
    resetRowSelectionRef.current = () => table.resetRowSelection();
  }, [table]);

  useEffect(() => () => clearMoveSelection(), []);

  const rowSelection = table.state.rowSelection;
  // Selection is page-scoped: row ids are nodeIds (see getRowId) and the table
  // uses manual filtering, so the served rows are the whole row model.
  const selectedRows = useMemo(
    () => displayItems.filter((row) => rowSelection[row.nodeId]),
    [displayItems, rowSelection],
  );
  const effectiveSelectedCount = selectedRows.length;
  const getSelectedRows = useCallback(() => selectedRows, [selectedRows]);

  useEffect(() => {
    if (!canContentMove) {
      setMoveFolderSelection([]);
      setMoveDocumentSelection([]);
      return;
    }
    const folders: MoveEntry[] = [];
    const docs: MoveEntry[] = [];
    for (const row of getSelectedRows()) {
      if (row.kind === "folder" || row.kind === "section") {
        folders.push({ itemType: "folder", id: row.nodeId, name: row.name });
      } else {
        docs.push({
          itemType: "document",
          id: row.documentId,
          name: row.name,
          nodeId: row.nodeId,
        });
      }
    }
    setMoveFolderSelection(folders);
    setMoveDocumentSelection(docs);
  }, [canContentMove, getSelectedRows]);

  useEffect(() => {
    return subscribeContentMoveSuccess(() => resetSelection());
  }, [resetSelection]);

  const bulk = useContentBulkActions({
    scope,
    activeFilter,
    isDataroom: !!isDataroom,
    dataroomId,
    hasTrashRecovery: documentsTable.hasTrashRecovery,
    canPermanentDeleteInTrash: documentsTable.canPermanentDeleteInTrash,
    onTrashLocked: () => documentsTable.trashGate.guard(() => undefined),
    onSuccess: () => resetSelection(),
    readOnly: roomReadOnly,
  });

  const { clearTrashRows, checkLimit } = bulk;

  const {
    trashConfirm,
    setTrashConfirm,
    isTrashBusy,
    isTrashLoading,
    handleTrashAction,
    runTrashConfirm,
  } = useTrashActions({
    selectionScopeKey,
    fetchTrashRows,
    clearTrashRows,
    hasTrashRecovery: documentsTable.hasTrashRecovery,
    canPermanentDeleteInTrash: documentsTable.canPermanentDeleteInTrash,
    onTrashLocked: () => documentsTable.trashGate.guard(() => undefined),
  });

  const getMoveItem = useCallback((row: ContentTableRow) => {
    if (row.kind === "folder" || row.kind === "section") {
      return { itemType: "folder" as const, id: row.nodeId, name: row.name };
    }
    return {
      itemType: "document" as const,
      id: row.documentId,
      name: row.name,
      nodeId: row.nodeId,
    };
  }, []);

  const beginBulkAddToRoom = useCallback(
    (mode: "add" | "move", rows: ContentNodeRow[]) => {
      const usable = rows.filter((row) => row.kind !== "section");
      if (usable.length === 0) return;
      if (!checkLimit(usable)) return;
      rowActions.guardRooms(() => {
        const { documents, folders } = splitContentRows(usable);
        rowActions.setSelectedItems({ documents, folders });
        rowActions.setAddToRoomMode(mode);
        rowActions.setAddRoomOpen(true);
      });
    },
    [checkLimit, rowActions], // bag memoized in useFolderRowActions
  );

  const beginBulkTransfer = useCallback(
    (mode: "copy" | "move", rows: ContentNodeRow[]) => {
      const usable = rows.filter((row) => row.kind !== "section");
      if (usable.length === 0) return;
      if (!checkLimit(usable)) return;
      rowActions.guardRooms(() => {
        const { documents, folders } = splitContentRows(usable);
        rowActions.setSelectedItems({ documents, folders });
        rowActions.setTransferToOtherMode(mode);
        rowActions.setTransferRoomOpen(true);
      });
    },
    [checkLimit, rowActions], // bag memoized in useFolderRowActions
  );

  const openBulkAssignTags = documentsTable.assignTagsFlow.openBulk;
  const beginBulkAssignTags = useCallback(
    (rows: ContentNodeRow[]) => {
      const usable = rows.filter((row) => row.kind !== "section");
      if (usable.length === 0) return;
      if (!checkLimit(usable)) return;
      const { documentRows, folderRows } = splitContentRows(usable);
      openBulkAssignTags({
        targets: [
          ...folderRows.map(
            (row) =>
              ({
                contentType: isDataroom ? "dataroomFolder" : "folder",
                id: row.nodeId,
              }) as const,
          ),
          ...documentRows.map(
            (row) =>
              ({
                contentType: isDataroom ? "dataroomDocument" : "document",
                id: isDataroom ? row.nodeId : row.documentId,
                nodeId: row.nodeId,
              }) as const,
          ),
        ],
        countLabel: "item",
      });
    },
    [checkLimit, openBulkAssignTags, isDataroom],
  );

  // Row shortcuts (provider ignores typing in inputs/open dialogs); priority 6
  // beats trash-view Delete (5) so a selection always wins.
  const renameSelectedRow = useCallback(() => {
    const [row] = getSelectedRows();
    if (!row) return;
    if (row.kind === "section") {
      // Inline editor only exists for rendered rows; never queue off-page renames.
      if (displayItems.some((item) => item.nodeId === row.nodeId)) {
        requestSectionRename(row.nodeId);
      }
    } else if (row.kind === "folder") {
      rowActions.handleFolderAction("rename", toFolderItem(row, !!isDataroom));
    } else {
      documentsTable.setRenameDocument({
        id: row.documentId,
        name: row.name,
        nodeId: row.nodeId,
      });
    }
  }, [displayItems, documentsTable, getSelectedRows, isDataroom, rowActions]);
  useKeyboardShortcut("f2", renameSelectedRow, {
    enabled: effectiveSelectedCount === 1 && activeFilter !== "deleted",
    priority: 6,
  });

  const deleteSelectedRows = useCallback(() => {
    const rows = getSelectedRows();
    if (rows.length === 0) return;
    if (activeFilter === "deleted") {
      bulk.beginBulkPermanentDelete(rows);
    } else {
      bulk.beginBulkTrash(rows);
    }
  }, [activeFilter, bulk, getSelectedRows]);
  useKeyboardShortcut(["delete", "backspace"], deleteSelectedRows, {
    enabled: effectiveSelectedCount > 0,
    priority: 6,
  });

  const selectedRowsForMenu = useMemo(
    () => (effectiveSelectedCount > 1 ? getSelectedRows() : []),
    [effectiveSelectedCount, getSelectedRows],
  );

  return (
    <>
      {membersTruncated ? (
        <p role="status" className="text-muted-foreground mb-2 text-xs">
          {t`Owner filters list only the first 500 members. Narrow the list with search in Members settings.`}
        </p>
      ) : null}
      <Body
        table={table}
        canReorder={canReorder}
        displayItems={displayItems}
        onSortableMove={handleSortableMove}
        isReorderSaving={isReorderSaving}
        canContentMove={canContentMove}
        isDataroom={!!isDataroom}
        getMoveItem={getMoveItem}
        isLoading={isLoading}
        isFetching={isFetching}
        skeletonRowCount={skeletonRowCount}
        emptyState={emptyState}
        actionBarVisible={effectiveSelectedCount > 0}
        renderRowContextMenu={(item) => (
          <ContentRowContextMenu
            item={item}
            activeFilter={activeFilter}
            rowSelection={rowSelection}
            effectiveSelectedCount={effectiveSelectedCount}
            selectedRowsForMenu={selectedRowsForMenu}
            roomReadOnly={!!roomReadOnly}
            isDataroom={!!isDataroom}
            isPersonal={isPersonal}
            dataroomId={dataroomId}
            documentsTable={{
              canPermanentDeleteInTrash:
                documentsTable.canPermanentDeleteInTrash,
              hasTrashRecovery: documentsTable.hasTrashRecovery,
            }}
            bulk={bulk}
            onAssignTags={beginBulkAssignTags}
            getSelectedRows={getSelectedRows}
            columnsApi={columnsApi}
            rowActions={rowActions}
          />
        )}
        actionBar={
          <ContentActionBar
            table={table}
            activeFilter={activeFilter}
            flags={{
              isPersonal,
              isDataroom: !!isDataroom,
              readOnly: roomReadOnly,
              hasTrashRecovery: documentsTable.hasTrashRecovery,
              canPermanentDeleteInTrash:
                documentsTable.canPermanentDeleteInTrash,
              hasDatarooms: documentsTable.hasDatarooms,
            }}
            getSelectedRows={getSelectedRows}
            selectedCount={effectiveSelectedCount}
            onClearSelection={resetSelection}
            onTrash={bulk.beginBulkTrash}
            onRestore={bulk.beginBulkRestore}
            onPermanentDelete={bulk.beginBulkPermanentDelete}
            onMoveToFolder={(rows) => void bulk.beginBulkMoveToFolder(rows)}
            onMoveAcrossSpaces={bulk.beginBulkMoveAcrossSpaces}
            onSetLibraryVisible={bulk.beginBulkSetLibraryVisible}
            onAddToRoom={beginBulkAddToRoom}
            onTransfer={beginBulkTransfer}
            onAssignTags={beginBulkAssignTags}
            onCreateDataroom={(row) => {
              if (row.kind !== "folder") return;
              rowActions.beginBulkCreateDataroom(
                toFolderItem(row, !!isDataroom),
              );
            }}
          />
        }
        toolbar={
          <TableToolbar table={table} disabled={isLoading}>
            <ContentFiltersButton filters={filters} disabled={isLoading} />
            <TrashToolbarActions
              visible={activeFilter === "deleted" && !roomReadOnly}
              hasTrashRecovery={documentsTable.hasTrashRecovery}
              canPermanentDeleteInTrash={
                documentsTable.canPermanentDeleteInTrash
              }
              isTrashLoading={isTrashLoading}
              onRestoreAll={() => void handleTrashAction("restore-all")}
              onEmptyTrash={() => void handleTrashAction("empty")}
            />
            <TableSortList table={table} align="end" disabled={isLoading} />
          </TableToolbar>
        }
      />
      <TableActiveFiltersBar
        items={filters.items}
        onClearAll={() => {
          filters.clearAll();
          table.resetColumnFilters();
        }}
        filtersTooltip={t`Active filters applied to content`}
        stackAboveActionBar={effectiveSelectedCount > 0}
      />

      {rowActions.folderRowActionDialogs}
      <DocumentsDialogs
        organizationSlug={organizationSlug}
        organizationId={organizationId}
        data={documentsTable}
        table={{ resetRowSelection: resetSelection }}
      />

      <TrashConfirmDialog
        trashConfirm={trashConfirm}
        isTrashBusy={isTrashBusy}
        onOpenChange={(open) => {
          if (!open && !isTrashBusy) setTrashConfirm(null);
        }}
        onConfirm={() => void runTrashConfirm()}
      />
    </>
  );
}
