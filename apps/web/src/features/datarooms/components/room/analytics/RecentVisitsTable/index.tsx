"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { TableSectionHeader } from "@hvelv/ui/components/dataTable/sectionHeader";
import { TableSortList } from "@hvelv/ui/components/dataTable/sortList";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { TableToolbar } from "@hvelv/ui/components/dataTable/toolbar";
import { FileDown, Users } from "@hvelv/ui/components/icons";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";

import { VisitsTableEmptyState } from "@/components/common/dataTableEmptyStates";
import { DataTableErrorBanner } from "@/components/common/dataTableStatus";
import { TableActiveFiltersBar } from "@/components/common/TableActiveFiltersBar";
import { VerifiedFilterButton } from "@/components/common/VerifiedFilterButton";
import { CoreMetrics, type CoreMetric } from "@/components/metrics/CoreMetrics";
import {
  ANALYTICS_MAX_PER_PAGE,
  ANALYTICS_PAGE_SIZE_OPTIONS,
  RECENT_VISITS_PAGE_KEY,
  RECENT_VISITS_PER_PAGE_KEY,
  RECENT_VISITS_SORT_KEY,
  RECENT_VISITS_VERIFIED_KEY,
  useRecentVisitsTableData,
  useRoomViewerOptions,
  VisitUploadsList,
} from "@/features/analytics";
import { useVerifiedChips, useVerifiedFilterKey } from "@/features/content";
import { useOrgIdentity } from "@/features/organization";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { rvKeys } from "@/lib/constants/tableQueryKeys";
import type { OrgScope } from "@/lib/query/orgScope";
import { toggleSetValue } from "@/lib/utils/toggleSetValue";

import { RecentVisitDocumentsTable } from "../RecentVisitDocumentsTable";
import { useRecentVisitsColumns } from "./useRecentVisitsColumns";

const ExportRecentVisitsDialog = dynamic(
  () =>
    import("@/features/content").then((mod) => mod.ExportRecentVisitsDialog),
  { ssr: false },
);

type RecentVisitsTableProps = OrgScope & {
  dataroomId: string;
  groupId?: string | undefined;
  linkId?: string | undefined;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  embedded?: boolean | undefined;
  /** The window is a rolling preset: the table may refresh itself. */
  liveUpdates?: boolean | undefined;
};

export function RecentVisitsTable({
  organizationSlug,
  organizationId: organizationIdProp,
  dataroomId,
  groupId,
  linkId,
  startDate,
  endDate,
  embedded = false,
  liveUpdates,
}: RecentVisitsTableProps) {
  const { organizationId: shellOrganizationId } = useOrgIdentity();
  const organizationId = organizationIdProp ?? shellOrganizationId;
  const { t } = useLingui();
  const exportTimeZone = useResolvedTimezone();
  const linkQueryKeys = linkId ? rvKeys(linkId) : null;
  const viewerFilterId = linkQueryKeys?.viewer ?? "viewer";
  const pageKey = linkQueryKeys?.page ?? RECENT_VISITS_PAGE_KEY;
  const verifiedKey = linkQueryKeys?.verified ?? RECENT_VISITS_VERIFIED_KEY;
  const verifiedFilter = useVerifiedFilterKey(verifiedKey, pageKey);
  const verifiedChips = useVerifiedChips(verifiedFilter);
  const [exportOpen, setExportOpen] = useState(false);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());

  const toggleRowExpanded = useCallback((viewId: string) => {
    setExpandedRows((prev) => {
      return toggleSetValue(prev, viewId);
    });
  }, []);

  const {
    visits,
    total,
    pageCount,
    perPage,
    totalDownloads,
    totalUploads,
    uniqueViewers,
    totalDocumentsVisited,
    viewers,
    sortId,
    sortDesc,
    isPending,
    isFetching,
    error,
    refetch,
  } = useRecentVisitsTableData({
    organizationSlug,
    organizationId,
    dataroomId,
    groupId,
    linkId,
    startDate,
    endDate,
    liveUpdates,
    queryKeys: linkQueryKeys
      ? {
          page: linkQueryKeys.page,
          perPage: linkQueryKeys.perPage,
          sort: linkQueryKeys.sort,
          verified: linkQueryKeys.verified,
          viewer: linkQueryKeys.viewer,
          cursor: linkQueryKeys.cursor,
        }
      : undefined,
    refreshInterval: 11000,
  });

  const viewerOptions = useRoomViewerOptions({
    organizationSlug,
    organizationId,
    dataroomId,
    groupId,
    linkId,
    startDate,
    endDate,
    verifiedOnly: verifiedFilter.isActive,
    includeValues: viewers,
  });

  const columns = useRecentVisitsColumns({
    viewerFilterId,
    viewerFilterOptions: viewerOptions.options,
    onViewerSearch: viewerOptions.setSearch,
    expandedRows,
    toggleRowExpanded,
  });

  const { table } = useDataTable({
    data: visits,
    columns,
    pageCount: Math.max(pageCount, 1),
    maxPerPage: ANALYTICS_MAX_PER_PAGE,
    shallow: false,
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: perPage,
      },
      sorting: [{ id: "lastVisited", desc: true }],
    },
    queryKeys: {
      page: linkQueryKeys?.page ?? RECENT_VISITS_PAGE_KEY,
      perPage: linkQueryKeys?.perPage ?? RECENT_VISITS_PER_PAGE_KEY,
      sort: linkQueryKeys?.sort ?? RECENT_VISITS_SORT_KEY,
    },
  });

  const coreMetrics: CoreMetric[] | null = embedded
    ? null
    : [
        {
          kind: "views",
          label: t`Total Visits`,
          value: total,
          // Sessions, not view events: reloading the room stays one visit.
          tooltip: t`Total number of visit sessions to the dataroom in the selected time period. A viewer who reloads the room still counts as one visit.`,
        },
        {
          kind: "visitors",
          label: t`Unique Viewers`,
          value: uniqueViewers,
          tooltip: t`Total number of unique viewers who visited the dataroom in the selected time period.`,
        },
        {
          kind: "documents",
          label: t`Documents Visited`,
          value: totalDocumentsVisited,
          tooltip: t`Total number of documents viewed across all visits in the selected time period.`,
        },
        {
          kind: "downloads",
          label: t`Documents Downloaded`,
          value: totalDownloads,
          tooltip: t`Completed document downloads by viewers in the selected time period.`,
        },
        {
          kind: "uploads",
          label: t`Files Uploaded`,
          value: totalUploads,
          tooltip: t`Total number of documents uploaded by viewers in the selected time period.`,
        },
      ];

  return (
    <div className={embedded ? "space-y-4" : "space-y-6"}>
      {coreMetrics ? (
        <CoreMetrics
          metrics={coreMetrics}
          isLoading={isPending && visits.length === 0}
          // The tiles are room-wide, so a capped list does not change them.
        />
      ) : null}
      {coreMetrics && !embedded ? (
        <p role="note" className="text-muted-foreground text-xs">
          {t`The Documents Downloaded tile is room-wide; viewer, verified and table filters narrow the list only.`}
        </p>
      ) : null}

      <div className="mb-4 flex items-center justify-between gap-2">
        <TableSectionHeader
          icon={Users}
          title={t`Recent Visits`}
          count={total > 0 ? total : undefined}
          className="mb-0"
        />
        {!embedded ? (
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
            {exportOpen ? (
              <ExportRecentVisitsDialog
                rowCount={total}
                onOpenChange={setExportOpen}
                timezone={exportTimeZone}
                dataroomId={dataroomId}
                groupId={groupId}
                verifiedOnly={verifiedFilter.isActive}
                viewers={viewers}
                startDate={startDate}
                endDate={endDate}
                sortId={sortId}
                sortDesc={sortDesc}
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
        aria-busy={isPending || isFetching || undefined}
        isLoading={isPending && visits.length === 0}
        skeletonRowCount={Math.min(perPage, 10)}
        pageSizeOptions={[...ANALYTICS_PAGE_SIZE_OPTIONS]}
        hidePagination={false}
        // A cursor list: the end of the history is only reachable by
        // walking to it, so there is no last page to jump to.
        showLastPage={false}
        emptyState={error ? null : <VisitsTableEmptyState isDataroom />}
        enableExpanding
        expandedRows={expandedRows}
        onExpandedRowsChange={setExpandedRows}
        renderExpandedRow={(row) => {
          const visit = row.original;
          const uploads = visit.uploads;
          const hasDocs = visit.documentsVisited > 0;
          const hasUploads = uploads.length > 0;
          if (!hasDocs && !hasUploads) return null;

          return (
            <div key={visit.viewId} className="space-y-4">
              {hasDocs ? (
                <RecentVisitDocumentsTable
                  organizationSlug={organizationSlug}
                  dataroomId={dataroomId}
                  viewId={visit.viewId}
                  startDate={startDate}
                  endDate={endDate}
                />
              ) : null}
              {hasUploads ? (
                <VisitUploadsList
                  organizationSlug={organizationSlug}
                  uploads={uploads}
                />
              ) : null}
            </div>
          );
        }}
        getRowId={(row) => row.viewId}
      >
        <TableToolbar table={table} disabled={isPending}>
          <VerifiedFilterButton filter={verifiedFilter} />
          <TableSortList table={table} align="end" disabled={isPending} />
        </TableToolbar>
        {isPending ? (
          <span role="status" className="sr-only">
            {t`Loading visits…`}
          </span>
        ) : null}
      </DataTable>
      {verifiedChips.length > 0 ? (
        <TableActiveFiltersBar
          items={verifiedChips}
          onClearAll={verifiedFilter.clear}
          filtersTooltip={t`Active filters applied to visits`}
        />
      ) : null}
    </div>
  );
}
