"use client";

import { useCallback, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { useLingui } from "@lingui/react/macro";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { Button } from "@hvelv/ui/components/button";
import { type DateRange } from "@hvelv/ui/components/calendar";
import { type TableActiveFilter } from "@hvelv/ui/components/dataTable/activeFilters";
import { TableFacetedFilter } from "@hvelv/ui/components/dataTable/facetedFilter";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { TableViewOptions } from "@hvelv/ui/components/dataTable/viewOptions";
import { FileDown, X } from "@hvelv/ui/components/icons";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";
import type { Row } from "@hvelv/ui/types/dataTable";

import { AuditLogsEmpty } from "@/components/common/dataTableEmptyStates";
import { TableActiveFiltersBar } from "@/components/common/TableActiveFiltersBar";
import { VerifiedFilterButton } from "@/components/common/VerifiedFilterButton";
import {
  ANALYTICS_DEFAULT_PER_PAGE,
  ANALYTICS_MAX_PER_PAGE,
  ANALYTICS_PAGE_SIZE_OPTIONS,
  downloadDocumentIds,
  GatedDeviceOSLocation,
  isRoomViewedAction,
  useAuditFilterOptions,
  viewedDeviceFromLog,
} from "@/features/analytics";
import type { AuditLogEntry } from "@/features/analytics/server";
import type { VerifiedFilter } from "@/features/content";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";

import { isExpandableDownload } from "../Constants";
import { DownloadedDocs } from "../DownloadedDocs";
import { DateHeaderRow } from "./DateHeaderRow";
import { useAuditLogs, type AuditLogTableRow } from "./useAuditLogs";
import { useAuditLogsColumns } from "./useAuditLogsColumns";

const ExportAuditLogsDialog = dynamic(
  () => import("@/features/content").then((mod) => mod.ExportAuditLogsDialog),
  { ssr: false },
);

interface AuditLogsTableProps {
  total?: number | undefined;
  actionFilters?: string[] | undefined;
  auditLogs: AuditLogEntry[];
  pageCount: number;
  perPage?: number | undefined;
  hideDateHeaders?: boolean | undefined;
  hidePagination?: boolean | undefined;
  hideToolbar?: boolean | undefined;
  dateRange?: DateRange | undefined;
  verifiedFilter?: VerifiedFilter | undefined;
  verifiedChips?: TableActiveFilter[] | undefined;
  actionOptions?: Array<{ value: string; label: string }> | undefined;
  actorFilters?: string[] | undefined;
  targetFilters?: string[] | undefined;
  groupId?: string | undefined;
  isLoading?: boolean | undefined;
  isFetching?: boolean | undefined;
  error?: unknown;
}

export function AuditLogsTable({
  total,
  actionFilters,
  auditLogs,
  pageCount,
  perPage = ANALYTICS_DEFAULT_PER_PAGE,
  hideDateHeaders = false,
  hidePagination = false,
  hideToolbar = false,
  dateRange,
  verifiedFilter,
  verifiedChips,
  actionOptions,
  actorFilters,
  targetFilters,
  groupId,
  isLoading = false,
  isFetching = false,
  error,
}: AuditLogsTableProps) {
  const { t, i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const exportTimeZone = useResolvedTimezone();
  const [exportOpen, setExportOpen] = useState(false);
  const params = useParams();
  const organizationSlug = String(params["slug"]);
  const dataroomId = String(params["id"] ?? "");

  const data = useAuditLogs({
    auditLogs,
    hideDateHeaders,
    verifiedFilter,
    verifiedChips,
    actionOptions,
  });
  const actors = useAuditFilterOptions("actors", {
    organizationSlug,
    dataroomId,
    startDate: dateRange?.from,
    endDate: dateRange?.to,
    groupId,
    verifiedOnly: verifiedFilter?.isActive ?? false,
    includeValues: actorFilters,
    enabled: !hideToolbar,
  });

  const targetOpts = useAuditFilterOptions("targets", {
    organizationSlug,
    dataroomId,
    startDate: dateRange?.from,
    endDate: dateRange?.to,
    groupId,
    verifiedOnly: verifiedFilter?.isActive ?? false,
    includeValues: targetFilters,
    enabled: !hideToolbar,
  });

  const columns = useAuditLogsColumns({
    actorOptions: actors.options,
    onActorSearch: actors.setSearch,
    targetOptions: targetOpts.options,
    onTargetSearch: targetOpts.setSearch,
    actionOptions: data.actionOptions,
    expandedRows: data.expandedRows,
    toggleRow: data.toggleRow,
    organizationSlug,
    dataroomId,
  });

  const effectivePageCount = hidePagination ? 1 : pageCount;
  const effectivePageSize = hidePagination ? 1000 : perPage;

  const { table } = useDataTable({
    data: data.grouped,
    columns,
    pageCount: effectivePageCount,
    maxPerPage: ANALYTICS_MAX_PER_PAGE,
    shallow: hidePagination,
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: effectivePageSize,
      },
      sorting: [],
    },
    queryKeys: hidePagination
      ? undefined
      : {
          page: "page",
          perPage: "perPage",
        },
  });

  const isFiltered = table.state.columnFilters.length > 0;
  const filterableColumns = useMemo(
    () => table.getAllColumns().filter((column) => column.getCanFilter()),
    [table],
  );

  const onReset = useCallback(() => {
    table.resetColumnFilters();
  }, [table]);

  const renderColumnFilter = useCallback(
    (column: (typeof filterableColumns)[number]) => {
      const columnMeta = column.columnDef.meta;
      if (!columnMeta?.variant) return null;

      switch (columnMeta.variant) {
        case "select":
        case "multiSelect":
          return (
            <TableFacetedFilter
              key={column.id}
              column={column}
              title={columnMeta.label ?? column.id}
              options={columnMeta.options ?? []}
              multiple={columnMeta.variant === "multiSelect"}
              onSearchChange={columnMeta.onSearchChange}
            />
          );

        case "boolean":
        case "date":
        case "dateRange":
        case "number":
        case "range":
        case "text":
        default:
          return null;
      }
    },
    [],
  );

  const renderExpandedRow = useCallback(
    (row: Row<AuditLogTableRow>) => {
      if (row.original.type === "dateHeader") return null;
      const log = row.original;
      const action = log.action;

      if (isRoomViewedAction(action)) {
        const device = viewedDeviceFromLog(log, tr);
        if (device) {
          return (
            <div key={log.id}>
              <GatedDeviceOSLocation
                organizationSlug={organizationSlug}
                userAgent={device}
              />
            </div>
          );
        }
      }

      const documentIds = isExpandableDownload(action)
        ? downloadDocumentIds(log.metadata)
        : undefined;
      if (documentIds && documentIds.length > 0) {
        return (
          <div key={log.id}>
            <DownloadedDocs
              documentIds={documentIds}
              organizationSlug={organizationSlug}
              dataroomId={dataroomId}
              downloadedAt={log.timestamp}
            />
          </div>
        );
      }

      return null;
    },
    [organizationSlug, dataroomId, tr],
  );

  const renderCustomRow = useCallback(
    (row: Row<AuditLogTableRow>) => {
      if (hideDateHeaders || row.original.type !== "dateHeader") {
        return null;
      }
      const dateHeader = row.original;
      return (
        <DateHeaderRow
          key={dateHeader.id}
          dateKey={dateHeader.date}
          isCollapsed={data.collapsedDates.has(dateHeader.date)}
          columnCount={table.getAllColumns().length}
          timeZone={data.resolvedTimeZone}
          onToggle={data.toggleDateHeader}
        />
      );
    },
    [hideDateHeaders, table, data],
  );

  return (
    <>
      <DataTable
        table={table}
        aria-busy={isLoading || isFetching || undefined}
        isLoading={isLoading}
        skeletonRowCount={Math.min(effectivePageSize, 20)}
        emptyState={error ? null : <AuditLogsEmpty />}
        enableExpanding={true}
        expandedRows={data.expandedRows}
        onExpandedRowsChange={data.handleExpandedRowsChange}
        renderExpandedRow={renderExpandedRow}
        renderCustomRow={renderCustomRow}
        getRowId={(row) => row.id}
        hidePagination={hidePagination}
        // A cursor list: the end of the history is only reachable by
        // walking to it, so there is no last page to jump to.
        showLastPage={false}
        pageSizeOptions={[...ANALYTICS_PAGE_SIZE_OPTIONS]}
      >
        {!hideToolbar && (
          <div
            role="toolbar"
            aria-orientation="horizontal"
            aria-disabled={isLoading || undefined}
            className="flex w-full items-start justify-between gap-2 p-1"
          >
            <fieldset disabled={isLoading} className="contents">
              <div className="flex flex-1 flex-wrap items-center gap-2">
                {filterableColumns.map(renderColumnFilter)}
                {isFiltered && (
                  <Button
                    aria-label={t`Reset filters`}
                    variant="outline"
                    className="border-dashed"
                    icon={<X />}
                    text={t`Reset`}
                    onClick={onReset}
                  />
                )}
              </div>
              <div className="flex items-center gap-2">
                <VerifiedFilterButton filter={data.verified} />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8"
                  icon={<FileDown className="size-4" />}
                  text={t`Export`}
                  disabled={isLoading}
                  onClick={() => setExportOpen(true)}
                />
                {exportOpen ? (
                  <ExportAuditLogsDialog
                    rowCount={total}
                    onOpenChange={setExportOpen}
                    timezone={exportTimeZone}
                    dataroomId={dataroomId}
                    groupId={groupId}
                    verifiedOnly={verifiedFilter?.isActive ?? false}
                    actorType="all"
                    actors={actorFilters}
                    actions={actionFilters}
                    targets={targetFilters}
                    startDate={dateRange?.from ?? null}
                    endDate={dateRange?.to ?? null}
                  />
                ) : null}
                <TableViewOptions
                  table={table}
                  align="end"
                  disabled={isLoading}
                />
              </div>
            </fieldset>
          </div>
        )}
        {isLoading ? (
          <span role="status" className="sr-only">
            {t`Loading audit logs…`}
          </span>
        ) : null}
      </DataTable>
      {data.verifiedChips.length > 0 ? (
        <TableActiveFiltersBar
          items={data.verifiedChips}
          onClearAll={data.verified.clear}
        />
      ) : null}
    </>
  );
}
