"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { flexRender } from "@hvelv/ui/components/dataTable/index";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { TableToolbar } from "@hvelv/ui/components/dataTable/toolbar";
import { FileDown } from "@hvelv/ui/components/icons";
import { PinnedTableCell, TableRow } from "@hvelv/ui/components/table";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";
import { cn } from "@hvelv/ui/lib/utils";
import type { Row } from "@hvelv/ui/types/dataTable";

import { AuditViewersEmptyState } from "@/components/common/dataTableEmptyStates";
import { TableActiveFiltersBar } from "@/components/common/TableActiveFiltersBar";
import { VerifiedFilterButton } from "@/components/common/VerifiedFilterButton";
import {
  ANALYTICS_DEFAULT_PER_PAGE,
  ANALYTICS_MAX_PER_PAGE,
  ANALYTICS_PAGE_SIZE_OPTIONS,
  useRoomTargetOptions,
  useRoomViewerOptions,
  useTimeRange,
} from "@/features/analytics";
import type { AuditViewer } from "@/features/analytics/server";
import { useVerifiedChips, type VerifiedFilter } from "@/features/content";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { useTablePerPageState } from "@/hooks/query/useTableUrlState";
import { toggleSetValue } from "@/lib/utils/toggleSetValue";

import { Expanded } from "../Expanded";
import { useAuditViewerColumns } from "./useAuditViewerColumns";

const ExportViewersDialog = dynamic(
  () => import("@/features/content").then((mod) => mod.ExportViewersDialog),
  { ssr: false },
);

interface AuditViewersTableProps {
  viewers: AuditViewer[];
  pageCount: number;
  /** How many viewers the room holds, so the export can warn before it runs. */
  total?: number | undefined;
  selectedViewers?: string[] | undefined;
  selectedTargets?: string[] | undefined;
  dataroomId: string;
  organizationSlug: string;
  groupId?: string | undefined;
  verifiedFilter: VerifiedFilter;
  isLoading?: boolean | undefined;
  isFetching?: boolean | undefined;
  error?: unknown;
}

export function AuditViewersTable({
  viewers,
  pageCount,
  total,
  selectedViewers,
  selectedTargets,
  dataroomId,
  organizationSlug,
  groupId,
  verifiedFilter,
  isLoading = false,
  isFetching = false,
  error,
}: AuditViewersTableProps) {
  const { t } = useLingui();
  const perPage = useTablePerPageState(
    "perPage",
    ANALYTICS_DEFAULT_PER_PAGE,
    undefined,
    ANALYTICS_MAX_PER_PAGE,
  );
  const { timeRange, dateRange } = useTimeRange();
  const startDate = dateRange.from;
  const endDate = dateRange.to;
  const exportTimeZone = useResolvedTimezone();
  const verifiedChips = useVerifiedChips(verifiedFilter);
  const [expandedViewIds, setExpandedViewIds] = useState<Set<string>>(
    new Set(),
  );
  const [exportOpen, setExportOpen] = useState(false);

  const toggleExpand = useCallback((viewId: string) => {
    setExpandedViewIds((prev) => {
      return toggleSetValue(prev, viewId);
    });
  }, []);

  const optionsScope = {
    organizationSlug,
    dataroomId,
    groupId,
    startDate,
    endDate,
    verifiedOnly: verifiedFilter.isActive,
  };
  const viewerOptions = useRoomViewerOptions({
    ...optionsScope,
    includeValues: selectedViewers,
  });
  const targetOptions = useRoomTargetOptions({
    ...optionsScope,
    includeValues: selectedTargets,
  });

  const columns = useAuditViewerColumns({
    expandedViewIds,
    onToggleExpand: toggleExpand,
    viewerOptions: viewerOptions.options,
    targetOptions: targetOptions.options,
    onViewerSearch: viewerOptions.setSearch,
    onTargetSearch: targetOptions.setSearch,
    organizationSlug,
    dataroomId,
  });

  const { table } = useDataTable({
    data: viewers,
    columns,
    pageCount,
    maxPerPage: ANALYTICS_MAX_PER_PAGE,
    shallow: false,
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: perPage,
      },
    },
    queryKeys: {
      page: "page",
      perPage: "perPage",
    },
  });

  const selectedViewersForExport = selectedViewers;
  const selectedTargetsForExport = selectedTargets;

  const renderExpandedRow = useCallback(
    (row: Row<AuditViewer>) => {
      const viewId = row.original.viewId;
      return (
        <div key={viewId}>
          <Expanded
            key={`${viewId}:${timeRange}:${startDate?.toISOString() ?? ""}:${endDate?.toISOString() ?? ""}`}
            viewId={viewId}
            dataroomId={dataroomId}
            organizationSlug={organizationSlug}
            timeRange={timeRange}
            startDate={startDate}
            endDate={endDate}
          />
        </div>
      );
    },
    [dataroomId, organizationSlug, timeRange, startDate, endDate],
  );

  return (
    <div className="space-y-4">
      <DataTable
        table={table}
        aria-busy={isLoading || isFetching || undefined}
        isLoading={isLoading}
        skeletonRowCount={Math.min(perPage, 20)}
        pageSizeOptions={[...ANALYTICS_PAGE_SIZE_OPTIONS]}
        showLastPage={false}
        emptyState={error ? null : <AuditViewersEmptyState />}
        enableExpanding={true}
        expandedRows={expandedViewIds}
        onExpandedRowsChange={setExpandedViewIds}
        renderCustomRow={(row) => {
          const cells = row.getVisibleCells().map((cell) => (
            <PinnedTableCell key={cell.id} column={cell.column}>
              {flexRender(cell.column.columnDef.cell, cell.getContext())}
            </PinnedTableCell>
          ));

          const rowId = row.original.viewId;
          const isExpanded = expandedViewIds.has(rowId);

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
        }}
        renderExpandedRow={renderExpandedRow}
        getRowId={(row) => row.viewId}
      >
        <TableToolbar table={table} disabled={isLoading}>
          <VerifiedFilterButton filter={verifiedFilter} />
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
            <ExportViewersDialog
              rowCount={total}
              onOpenChange={setExportOpen}
              timezone={exportTimeZone}
              dataroomId={dataroomId}
              groupId={groupId}
              verifiedOnly={verifiedFilter.isActive}
              viewers={selectedViewersForExport}
              targets={selectedTargetsForExport}
              startDate={startDate}
              endDate={endDate}
            />
          ) : null}
        </TableToolbar>
        {isLoading ? (
          <span role="status" className="sr-only">
            {t`Loading viewers…`}
          </span>
        ) : null}
      </DataTable>
      {verifiedChips.length > 0 ? (
        <TableActiveFiltersBar
          items={verifiedChips}
          onClearAll={verifiedFilter.clear}
        />
      ) : null}
    </div>
  );
}
