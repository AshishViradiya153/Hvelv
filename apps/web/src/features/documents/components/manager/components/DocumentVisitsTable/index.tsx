"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useLingui } from "@lingui/react/macro";
import { parseAsString, useQueryState } from "nuqs";

import { flushNuqsUpdates, NUQS_OPTIONS } from "@hvelv/shared/lib/nuqs";
import { Button } from "@hvelv/ui/components/button";
import { flexRender } from "@hvelv/ui/components/dataTable/index";
import { TableSectionHeader } from "@hvelv/ui/components/dataTable/sectionHeader";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { TableToolbar } from "@hvelv/ui/components/dataTable/toolbar";
import { Eye, FileDown } from "@hvelv/ui/components/icons";
import { Separator } from "@hvelv/ui/components/separator";
import { PinnedTableCell, TableRow } from "@hvelv/ui/components/table";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";
import { cn } from "@hvelv/ui/lib/utils";
import type { Row } from "@hvelv/ui/types/dataTable";

import { VisitsTableEmptyState } from "@/components/common/dataTableEmptyStates";
import { DataTableErrorBanner } from "@/components/common/dataTableStatus";
import { TableActiveFiltersBar } from "@/components/common/TableActiveFiltersBar";
import {
  useVisitParams,
  ViewAnalyticsPanel as ViewAnalytics,
  VisitsFiltersButton,
} from "@/features/analytics";
import type { DocumentVisitSummary } from "@/features/analytics/server";
import {
  useDateFilter,
  useListValueFilter,
  useResetPageBeyondCount,
  useServedPage,
  useVerifiedFilter,
  useVisitTableFilters,
} from "@/features/content";
import { CustomFieldResponseView } from "@/features/documents/components";
import useDocumentVisitRooms from "@/features/documents/hooks/useDocumentVisitRooms";
import useDocVisits from "@/features/documents/hooks/useDocVisits";
import { useOrgIdentity } from "@/features/organization";
import { useDualExpandedRows } from "@/features/viewer";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";
import { createActiveFilterChip } from "@/lib/filters/activeFilterItems";

import { useDocumentVisitsColumns } from "./useDocumentVisitsColumns";

const ExportVisitsDialog = dynamic(
  () => import("@/features/content").then((mod) => mod.ExportVisitsDialog),
  { ssr: false },
);

interface DocumentVisitsTableProps {
  organizationSlug: string;
  documentId: string;
  documentType?: string | null | undefined;
  dataroomId?: string | undefined;
  enabled?: boolean | undefined;
  refreshInterval?: number | undefined;
  isLoading?: boolean | undefined;
}

export function DocumentVisitsTable({
  organizationSlug,
  documentId,
  documentType,
  dataroomId,
  enabled = true,
  refreshInterval,
  isLoading = false,
}: DocumentVisitsTableProps) {
  const { organizationId } = useOrgIdentity();
  const { t } = useLingui();
  const exportTimeZone = useResolvedTimezone();
  const [exportOpen, setExportOpen] = useState(false);
  const visitDateFilter = useDateFilter("documentVisits");
  const verifiedFilter = useVerifiedFilter("documentVisits");
  const downloadedFilter = useListValueFilter(
    QUERY_KEYS.documentVisits.downloaded,
    "documentVisits",
  );
  const agreementFilter = useListValueFilter(
    QUERY_KEYS.documentVisits.agreement,
    "documentVisits",
  );
  const internalFilter = useListValueFilter(
    QUERY_KEYS.documentVisits.internal,
    "documentVisits",
  );

  const {
    data: visitRoomsData,
    isLoading: visitRoomsLoading,
    isError: visitRoomsError,
  } = useDocumentVisitRooms({
    organizationSlug,
    organizationId,
    documentId,
    enabled: enabled && !dataroomId,
  });
  const visitRooms = useMemo(
    () => visitRoomsData?.rooms ?? [],
    [visitRoomsData],
  );
  const [roomParam, setRoomParam] = useQueryState(
    QUERY_KEYS.documentVisits.roomId,
    parseAsString.withOptions(NUQS_OPTIONS),
  );
  const selectedRoom = useMemo(
    () => visitRooms.find((room) => room.id === roomParam),
    [visitRooms, roomParam],
  );
  // The URL id is server-validated, so use it immediately instead of waiting
  // for the room options to resolve (which caused a second, unfiltered fetch).
  const effectiveDataroomId = dataroomId ?? roomParam ?? undefined;
  const {
    page: visitsPage,
    setPage: setVisitsPage,
    perPage,
    viewer,
    clearViewer,
  } = useVisitParams({
    page: QUERY_KEYS.documentVisits.page,
    perPage: "visitsPerPage",
    viewer: QUERY_KEYS.documentVisits.viewer,
  });

  const setRoom = useCallback(
    (next: string | null) => {
      flushNuqsUpdates(setRoomParam(next), setVisitsPage(1));
    },
    [setRoomParam, setVisitsPage],
  );

  useEffect(() => {
    if (roomParam && !selectedRoom && !visitRoomsLoading && !visitRoomsError)
      setRoom(null);
  }, [roomParam, selectedRoom, visitRoomsLoading, visitRoomsError, setRoom]);

  const { items: baseVisitFilterItems, clearAll: clearVisitFilters } =
    useVisitTableFilters({
      dateFilter: visitDateFilter,
      verifiedFilter,
      clearViewer,
      downloadedFilter,
      agreementFilter,
      internalFilter,
    });

  const visitFilterItems = useMemo(
    () =>
      selectedRoom
        ? [
            ...baseVisitFilterItems,
            createActiveFilterChip(
              "visit-room",
              selectedRoom.name,
              () => setRoom(null),
              { removeTooltip: t`Remove dataroom filter` },
            ),
          ]
        : baseVisitFilterItems,
    [baseVisitFilterItems, selectedRoom, setRoom, t],
  );
  const clearAllVisitFilters = useCallback(() => {
    clearVisitFilters();
    setRoom(null);
  }, [clearVisitFilters, setRoom]);

  const dataroomFilter = useMemo(
    () => ({
      enabled: !dataroomId && visitRooms.length > 0,
      options: visitRooms,
      selectedId: selectedRoom?.id,
      set: setRoom,
    }),
    [dataroomId, selectedRoom?.id, setRoom, visitRooms],
  );

  const {
    visits,
    total,
    pageCount,
    servedPage,
    isPlaceholderData,
    isPending: rawIsPending,
    isFetching,
    error,
    refetch,
  } = useDocVisits({
    organizationSlug,
    organizationId,
    documentId,
    dataroomId: effectiveDataroomId,
    page: visitsPage,
    perPage,
    viewer,
    dateFilter: visitDateFilter.dateFilter,
    verifiedOnly: verifiedFilter.isActive,
    downloadedOnly: downloadedFilter.isActive,
    agreementOnly: agreementFilter.isActive,
    internalOnly: internalFilter.isActive,
    enabled,
    refreshInterval,
  });

  const isPending = isLoading || Boolean(rawIsPending);

  // The page the server served, not the one that was asked for: the offset
  // window is shared, so a page past it does not exist.
  useServedPage(servedPage, visitsPage, setVisitsPage, isPlaceholderData);
  useResetPageBeyondCount(visitsPage, pageCount || visitsPage, setVisitsPage);

  const hasColumnFilters = Boolean(viewer);
  const hasActiveFilters =
    visitDateFilter.isActive ||
    verifiedFilter.isActive ||
    downloadedFilter.isActive ||
    agreementFilter.isActive ||
    internalFilter.isActive ||
    Boolean(selectedRoom) ||
    hasColumnFilters;
  const displayTotal = total;

  const {
    analyticsExpandedRows,
    customFieldExpandedRows,
    allExpandedRows,
    toggleAnalyticsExpanded,
    toggleCustomFieldExpanded,
    onExpandedRowsChange,
  } = useDualExpandedRows();
  const columns = useDocumentVisitsColumns({
    analyticsExpandedRows,
    customFieldExpandedRows,
    toggleAnalyticsExpanded,
    toggleCustomFieldExpanded,
    organizationSlug,
    documentType,
  });

  const { table } = useDataTable({
    data: visits,
    columns,
    pageCount,
    shallow: false,
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: perPage,
      },
      sorting: [{ id: "viewedAt", desc: true }],
      columnPinning: { start: [], end: ["actions"] },
    },
    queryKeys: {
      page: "visitsPage",
      perPage: "visitsPerPage",
    },
  });

  const renderCustomRow = useCallback(
    (row: Row<DocumentVisitSummary>) => {
      const cells = row.getVisibleCells().map((cell) => (
        <PinnedTableCell key={cell.id} column={cell.column}>
          {flexRender(cell.column.columnDef.cell, cell.getContext())}
        </PinnedTableCell>
      ));
      const isExpanded = allExpandedRows.has(row.original.viewId);

      return (
        <TableRow
          data-state={row.getIsSelected() && "selected"}
          className={cn(
            "hover:bg-muted/50 transition-colors",
            isExpanded && "border-b-0",
          )}
        >
          {cells}
        </TableRow>
      );
    },
    [allExpandedRows],
  );

  const renderExpandedRow = useCallback(
    (row: Row<DocumentVisitSummary>) => {
      const visit = row.original;
      if (!documentId || !organizationSlug) return null;

      const showAnalytics = analyticsExpandedRows.has(visit.viewId);
      const showCustomFields = customFieldExpandedRows.has(visit.viewId);
      if (!showAnalytics && !showCustomFields) return null;

      return (
        <div key={visit.viewId}>
          <div className="space-y-6">
            {showAnalytics && (
              <ViewAnalytics
                organizationSlug={organizationSlug}
                organizationId={organizationId}
                documentId={documentId}
                viewId={visit.viewId}
                documentPageCount={visit.documentPageCount}
                versionNumber={visit.versionNumber}
                versionPageCount={visit.versionPageCount}
                documentType={visit.documentType}
                documentContentType={visit.documentContentType}
                documentLength={visit.documentLength}
                sheetNames={visit.sheetNames}
                isDownloadOnly={visit.isDownloadOnly}
                viewedAt={visit.viewedAt}
              />
            )}
            {showAnalytics &&
              showCustomFields &&
              visit.hasCustomFieldResponse && <Separator />}
            {showCustomFields &&
              visit.hasCustomFieldResponse &&
              visit.linkId && (
                <CustomFieldResponseView
                  organizationSlug={organizationSlug}
                  organizationId={organizationId}
                  linkId={visit.linkId}
                  viewId={visit.viewId}
                />
              )}
          </div>
        </div>
      );
    },
    [
      analyticsExpandedRows,
      customFieldExpandedRows,
      documentId,
      organizationId,
      organizationSlug,
    ],
  );

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-2">
        <TableSectionHeader
          icon={Eye}
          title={t`Visits`}
          count={displayTotal}
          countSkeleton={isPending}
          className="mb-0"
        />
        {documentId && organizationSlug ? (
          <div className="flex shrink-0 items-center">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8"
              icon={<FileDown className="size-4" />}
              text={t`Export`}
              disabled={isPending}
              onClick={() => setExportOpen(true)}
            />
            {exportOpen && !isPending ? (
              <ExportVisitsDialog
                rowCount={displayTotal}
                onOpenChange={setExportOpen}
                documentId={documentId}
                dataroomId={effectiveDataroomId}
                timezone={exportTimeZone}
                verifiedOnly={verifiedFilter.isActive}
                viewer={viewer}
                fromIso={visitDateFilter.fromIso}
                toIso={visitDateFilter.toIso}
                downloadedOnly={downloadedFilter.isActive}
                agreementOnly={agreementFilter.isActive}
                internalOnly={internalFilter.isActive}
              />
            ) : null}
          </div>
        ) : null}
      </div>
      {error ? (
        <DataTableErrorBanner
          error={error}
          hasRows={visits.length > 0}
          fallback={t`Visits could not be loaded.`}
          onRetry={() => void refetch()}
        />
      ) : null}
      <DataTable
        table={table}
        showLastPage={false}
        aria-busy={isPending || isFetching || undefined}
        emptyState={
          error ? null : (
            <VisitsTableEmptyState hasActiveFilters={hasActiveFilters} />
          )
        }
        enableExpanding={true}
        expandedRows={allExpandedRows}
        onExpandedRowsChange={onExpandedRowsChange}
        renderCustomRow={renderCustomRow}
        renderExpandedRow={renderExpandedRow}
        getRowId={(row) => row.viewId}
        isLoading={isPending && visits.length === 0}
        skeletonRowCount={perPage}
      >
        <TableToolbar table={table} disabled={isPending}>
          <VisitsFiltersButton
            dateFilter={visitDateFilter}
            verifiedFilter={verifiedFilter}
            downloadedFilter={downloadedFilter}
            agreementFilter={agreementFilter}
            internalFilter={internalFilter}
            dataroom={dataroomFilter}
            onClearAll={clearAllVisitFilters}
          />
        </TableToolbar>
        {isPending ? (
          <span role="status" className="sr-only">
            {t`Loading visits…`}
          </span>
        ) : null}
      </DataTable>
      <TableActiveFiltersBar
        items={visitFilterItems}
        onClearAll={clearAllVisitFilters}
        filtersTooltip={t`Active filters applied to visits`}
      />
    </>
  );
}
