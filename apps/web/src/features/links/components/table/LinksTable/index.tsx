"use client";

import { useEffect, useMemo, useRef } from "react";
import { useLingui } from "@lingui/react/macro";

import { PAGE_MAX_OFFSET } from "@hvelv/shared/api/pagination";
import { NUQS_OPTIONS } from "@hvelv/shared/lib/nuqs";
import { Button } from "@hvelv/ui/components/button";
import { flexRender } from "@hvelv/ui/components/dataTable/index";
import { TableSortList } from "@hvelv/ui/components/dataTable/sortList";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { TableToolbar } from "@hvelv/ui/components/dataTable/toolbar";
import { FileCsv } from "@hvelv/ui/components/icons";
import { PinnedTableCell, TableRow } from "@hvelv/ui/components/table";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";
import { cn } from "@hvelv/ui/lib/utils";

import { LinksTableEmptyState } from "@/components/common/dataTableEmptyStates";
import { DataTableErrorBanner } from "@/components/common/dataTableStatus";
import { ListTruncationNotice } from "@/components/common/ListTruncationNotice";
import { TableActiveFiltersBar } from "@/components/common/TableActiveFiltersBar";
import { lockIcon } from "@/features/billing";
import {
  LINKS_TABLE_PAGE_KEY,
  LINKS_TABLE_PER_PAGE_KEY,
} from "@/features/content";
import { InviteTab } from "@/features/sharing";

import { ExpandedLinkVisits } from "../LinksTable.cells";
import { LinksTableFilter } from "../LinksTableFilter";
import { ActionBar } from "./ActionBar";
import { Dialogs } from "./Dialogs";
import { Header } from "./Header";
import { useLinksTableActions } from "./useLinksTableActions";
import { useLinksTableBulkArchive } from "./useLinksTableBulkArchive";
import { useLinksTableColumns } from "./useLinksTableColumns";
import { useLinksTableState, type LinksTableProps } from "./useLinksTableState";

export function LinksTable({
  links,
  total,
  pageCount,
  perPage,
  documentId,
  dataRoomId,
  groupId,
  organizationSlug,
  organizationId,
  linkPresets,
  agreements,
  tags,
  documentDownloadOnly = false,
  documentType,
  fileRequestMode = false,
  resourceName,
  advGate: shared,
  linkTableFilters,
  readOnly = false,
  emptyReason,
  isLoading = false,
  isFetching = false,
  error,
  onRetry,
}: LinksTableProps) {
  const { t } = useLingui();
  const resetRowSelectionRef = useRef(() => {});
  const retainRowSelectionRef = useRef<(ids: string[]) => void>(() => {});
  const state = useLinksTableState({
    links,
    documentId,
    dataRoomId,
    groupId,
    organizationSlug,
    organizationId,
    linkPresets,
    agreements,
    tags,
    documentDownloadOnly,
    documentType,
    fileRequestMode,
    resourceName,
    advGate: shared,
    linkTableFilters,
  });
  const actions = useLinksTableActions({
    organizationId,
    organizationSlug,
    startTransition: state.startTransition,
    isArchivedView: state.isArchivedView,
    assignTagsFlow: state.assignTagsFlow,
    setEditingLink: state.setEditingLink,
    setEditOpen: state.setEditOpen,
  });
  const bulkArchive = useLinksTableBulkArchive({
    state,
    onClearSelection: () => resetRowSelectionRef.current(),
    onRetainSelection: (ids) => retainRowSelectionRef.current(ids),
  });
  const {
    isArchivedView,
    handleToggleArchived,
    hasLinkTableListFilter,
    domainFilterOptions,
    linkTagOptions,
    linkActiveFilterItems,
    csvImportShortcut,
    showDataroomAudienceFilter,
    expandedRows,
    setExpandedRows,
    isDataroomLinks,
    nameFilter,
    setNameFilter,
    organization,
    advGate,
    setBulkOpen,
  } = state;
  const columns = useLinksTableColumns({
    state,
    actions,
    readOnly,
  });

  const { table } = useDataTable({
    data: links,
    columns,
    pageCount: Math.max(pageCount, 1),
    ...NUQS_OPTIONS,
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: perPage,
      },
      sorting: [{ id: "updatedAt", desc: true }],
      columnPinning: { start: [], end: ["actions"] },
    },
    queryKeys: {
      page: LINKS_TABLE_PAGE_KEY,
      perPage: LINKS_TABLE_PER_PAGE_KEY,
      sort: "linksSort",
    },
    getRowId: (originalRow) => originalRow.id,
    selectionScopeKey: `links:${organizationSlug}:${
      isArchivedView ? "archived" : "active"
    }:${dataRoomId ?? ""}:${groupId ?? ""}:${documentId ?? ""}:${
      fileRequestMode ? "file-request" : "links"
    }`,
  });

  useEffect(() => {
    resetRowSelectionRef.current = () => table.resetRowSelection();
    retainRowSelectionRef.current = (ids) =>
      table.setRowSelection(Object.fromEntries(ids.map((id) => [id, true])));
  });

  const hasActiveFilters = useMemo(() => {
    return Boolean(
      nameFilter?.trim() ||
      linkTableFilters.tag.selectedIds.length > 0 ||
      hasLinkTableListFilter,
    );
  }, [hasLinkTableListFilter, nameFilter, linkTableFilters.tag.selectedIds]);

  const hasBulkSelection = table.getFilteredSelectedRowModel().rows.length > 0;
  const linksTitle = useMemo(() => {
    if (fileRequestMode) {
      return t`Collect links`;
    }
    if (groupId !== undefined) {
      return t`Group Links`;
    }
    if (dataRoomId !== undefined) {
      return t`Dataroom and Groups Links`;
    }
    return t`Links`;
  }, [t, fileRequestMode, groupId, dataRoomId]);

  return (
    <>
      <Header
        title={linksTitle}
        count={total}
        countSkeleton={isLoading}
        disabled={isLoading}
        isArchivedView={isArchivedView}
        onToggleArchived={handleToggleArchived}
      />
      <ListTruncationNotice total={total} cap={PAGE_MAX_OFFSET} />
      {error ? (
        <DataTableErrorBanner
          error={error}
          hasRows={links.length > 0}
          fallback={t`Links could not be loaded.`}
          onRetry={onRetry}
        />
      ) : null}
      <DataTable
        table={table}
        aria-busy={isLoading || isFetching || undefined}
        isLoading={isLoading}
        skeletonRowCount={perPage}
        emptyState={
          error ? null : (
            <LinksTableEmptyState
              isArchivedView={isArchivedView}
              hasActiveFilters={hasActiveFilters}
              emptyReason={emptyReason}
              isDataroomLinks={isDataroomLinks}
              groupId={groupId}
              onBackToActive={handleToggleArchived}
            />
          )
        }
        enableExpanding={true}
        expandedRows={expandedRows}
        onExpandedRowsChange={setExpandedRows}
        renderExpandedRow={(row) => {
          const link = row.original;
          return (
            <div key={link.id}>
              <ExpandedLinkVisits
                linkId={link.id}
                organizationSlug={organizationSlug}
                organizationId={organizationId}
                dataRoomId={dataRoomId ?? link.dataRoomId ?? undefined}
                groupId={link.groupId ?? groupId}
                fileRequestMode={fileRequestMode}
                documentType={documentType}
              />
              <InviteTab
                organizationSlug={organizationSlug}
                organizationId={organizationId}
                organizationName={organization?.name ?? organizationSlug}
                link={link}
                readOnly={readOnly}
                inviteLocked={advGate.locked}
                guardInvite={(onAllow) =>
                  advGate.guard(onAllow, "emailInvites")
                }
              />
            </div>
          );
        }}
        renderCustomRow={(row) => {
          const link = row.original;
          const isInactive = !link.isActive;
          const cells = row.getVisibleCells().map((cell) => (
            <PinnedTableCell key={cell.id} column={cell.column}>
              {flexRender(cell.column.columnDef.cell, cell.getContext())}
            </PinnedTableCell>
          ));

          const rowId = row.original.id;
          const isExpanded = expandedRows.has(rowId);

          return (
            <TableRow
              data-state={row.getIsSelected() && "selected"}
              className={cn(
                isInactive && "opacity-50",
                isExpanded && "border-b-0",
              )}
            >
              {cells}
            </TableRow>
          );
        }}
        getRowId={(row) => row.id}
        actionBar={
          <ActionBar
            table={table}
            state={state}
            actions={actions}
            bulkArchive={bulkArchive}
            readOnly={readOnly}
          />
        }
      >
        <TableToolbar
          table={table}
          disabled={isLoading}
          end={
            (fileRequestMode || documentId || dataRoomId) && !readOnly ? (
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-8 w-8"
                disabled={isLoading}
                tooltip={
                  fileRequestMode
                    ? t`Import collect links from CSV (${csvImportShortcut})`
                    : t`Import from CSV (${csvImportShortcut})`
                }
                onClick={() => {
                  if (fileRequestMode) {
                    advGate.guard(() => setBulkOpen(true), "collect");
                    return;
                  }
                  setBulkOpen(true);
                }}
                icon={lockIcon(
                  fileRequestMode && advGate.locked,
                  <FileCsv className="h-4 w-4" />,
                )}
              />
            ) : null
          }
        >
          <LinksTableFilter
            filters={linkTableFilters}
            domainOptions={domainFilterOptions}
            tagOptions={linkTagOptions}
            showDataroomAudienceFilter={showDataroomAudienceFilter}
            isFilterActive={hasLinkTableListFilter}
          />
          <TableSortList table={table} align="end" disabled={isLoading} />
        </TableToolbar>
        {isLoading ? (
          <span role="status" className="sr-only">
            {t`Loading links…`}
          </span>
        ) : null}
      </DataTable>
      <TableActiveFiltersBar
        items={linkActiveFilterItems}
        onClearAll={() => {
          linkTableFilters.clearAllFilters();
          void setNameFilter(null);
        }}
        filtersTooltip={t`Active link filters applied to this table`}
        stackAboveActionBar={hasBulkSelection}
      />
      <Dialogs
        state={state}
        actions={actions}
        bulkArchive={bulkArchive}
        table={table}
        shared={shared}
      />
    </>
  );
}
