"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { useLingui } from "@lingui/react/macro";

import { PAGE_MAX_OFFSET } from "@hvelv/shared/api/pagination";
import { Button } from "@hvelv/ui/components/button";
import { TableSectionHeader } from "@hvelv/ui/components/dataTable/sectionHeader";
import { TableSortList } from "@hvelv/ui/components/dataTable/sortList";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { TableToolbar } from "@hvelv/ui/components/dataTable/toolbar";
import { FileDown, FileText } from "@hvelv/ui/components/icons";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";

import { MostVisitedDocsEmpty } from "@/components/common/dataTableEmptyStates";
import { DataTableErrorBanner } from "@/components/common/dataTableStatus";
import { ListTruncationNotice } from "@/components/common/ListTruncationNotice";
import { CoreMetrics, type CoreMetric } from "@/components/metrics/CoreMetrics";
import {
  ANALYTICS_DEFAULT_PER_PAGE,
  ANALYTICS_MAX_PER_PAGE,
  formatDurationSeconds,
  MOST_VISITED_PAGE_KEY,
  MOST_VISITED_PER_PAGE_KEY,
  MOST_VISITED_SORT_KEY,
  useMostVisitedTableData,
} from "@/features/analytics";
import { getListPerPageParser, listPageParser } from "@/features/content";
import { useOrgIdentity } from "@/features/organization";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import type { OrgScope } from "@/lib/query/orgScope";
import { toggleSetValue } from "@/lib/utils/toggleSetValue";

import { Expanded } from "../Expanded";
import { useMostVisitedColumns } from "./useMostVisitedColumns";

const ExportMostVisitedDialog = dynamic(
  () => import("@/features/content").then((mod) => mod.ExportMostVisitedDialog),
  { ssr: false },
);

const mostVisitedPerPageParser = getListPerPageParser(
  ANALYTICS_DEFAULT_PER_PAGE,
  ANALYTICS_MAX_PER_PAGE,
);

type Props = OrgScope & {
  dataroomId: string;
  groupId?: string | undefined;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
};

export function MostVisitedTable({
  organizationSlug,
  organizationId: organizationIdProp,
  dataroomId,
  groupId,
  startDate,
  endDate,
}: Props) {
  const { organizationId: shellOrganizationId } = useOrgIdentity();
  const organizationId = organizationIdProp ?? shellOrganizationId;
  const { t } = useLingui();
  const exportTimeZone = useResolvedTimezone();
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [exportOpen, setExportOpen] = useState(false);

  const toggleRowExpanded = useCallback((documentId: string) => {
    setExpandedRows((previous) => {
      return toggleSetValue(previous, documentId);
    });
  }, []);

  const {
    documents,
    total,
    pageCount,
    perPage,
    totalUniqueVisitors,
    totalViews,
    totalDownloads,
    totalTimeSpentSeconds,
    documentName,
    sortId,
    sortDesc,
    isPending,
    isFetching,
    error,
    refetch,
  } = useMostVisitedTableData({
    organizationSlug,
    organizationId,
    dataroomId,
    groupId,
    startDate,
    endDate,
  });

  const columns = useMostVisitedColumns({
    organizationSlug,
    dataroomId,
    expandedRows,
    toggleRowExpanded,
  });

  const { table } = useDataTable({
    data: documents,
    columns,
    pageCount: Math.max(pageCount, 1),
    shallow: false,
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: perPage,
      },
      sorting: [{ id: "views", desc: true }],
    },
    queryKeys: {
      page: MOST_VISITED_PAGE_KEY,
      perPage: MOST_VISITED_PER_PAGE_KEY,
      sort: MOST_VISITED_SORT_KEY,
    },
    pageParser: listPageParser,
    perPageParser: mostVisitedPerPageParser,
  });

  const coreMetrics: CoreMetric[] = [
    {
      kind: "views",
      label: t`Document Views`,
      value: totalViews,
      tooltip: t`Total number of document views across all documents in the selected time period. Opening the same document twice counts twice.`,
    },
    {
      kind: "visitors",
      label: t`Unique Viewers`,
      value: totalUniqueVisitors,
      tooltip: t`Total number of unique viewers who viewed documents in the selected time period.`,
    },
    {
      kind: "downloads",
      label: t`Documents Downloaded`,
      value: totalDownloads,
      tooltip: t`Completed document downloads by viewers in the selected time period.`,
    },
    {
      kind: "totalTime",
      label: t`Total Time Spent`,
      value: formatDurationSeconds(totalTimeSpentSeconds),
      tooltip: t`Total time spent viewing all documents across all visits in the selected time period.`,
    },
  ];

  return (
    <div className="space-y-6">
      <CoreMetrics metrics={coreMetrics} isLoading={isPending} />
      {documentName ? (
        <p role="note" className="text-muted-foreground text-xs">
          {t`Metrics above are room-wide; the name filter narrows the table only.`}
        </p>
      ) : null}

      <div className="mb-4 flex items-center justify-between gap-2">
        <TableSectionHeader
          icon={FileText}
          title={t`Most Visited Documents`}
          count={total > 0 ? total : undefined}
          className="mb-0"
        />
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
            <ExportMostVisitedDialog
              rowCount={total}
              onOpenChange={setExportOpen}
              timezone={exportTimeZone}
              dataroomId={dataroomId}
              groupId={groupId}
              documentName={documentName}
              startDate={startDate}
              endDate={endDate}
              sortId={sortId}
              sortDesc={sortDesc}
            />
          ) : null}
        </div>
      </div>

      {error ? (
        <DataTableErrorBanner
          error={error}
          hasRows={documents.length > 0}
          fallback={t`Documents could not be loaded.`}
          onRetry={() => void refetch()}
        />
      ) : null}
      <DataTable
        table={table}
        hidePagination={false}
        aria-busy={isPending || isFetching || undefined}
        isLoading={isPending && documents.length === 0}
        skeletonRowCount={Math.min(perPage, 10)}
        emptyState={error ? null : <MostVisitedDocsEmpty />}
        enableExpanding={true}
        expandedRows={expandedRows}
        onExpandedRowsChange={setExpandedRows}
        renderExpandedRow={(row) => {
          const documentRow = row.original;
          return (
            <div key={documentRow.documentId} className="space-y-2">
              <p className="text-muted-foreground px-4 pt-2 text-xs">
                {t`Version-level analytics for the primary document version in this dataroom. Row totals aggregate all versions in the selected period. Room totals above include removed documents, so they can exceed the sum of the rows shown.`}
              </p>
              <Expanded
                organizationSlug={organizationSlug}
                documentId={documentRow.documentId}
                documentType={documentRow.documentType}
                documentContentType={documentRow.documentContentType}
                dataroomId={dataroomId}
                groupId={groupId}
                track={{
                  views: documentRow.views,
                  visitors: documentRow.visitors,
                  lastViewed: documentRow.lastViewed,
                }}
                startDate={startDate}
                endDate={endDate}
              />
            </div>
          );
        }}
        getRowId={(row) => row.documentId}
      >
        <TableToolbar table={table} disabled={isPending}>
          <TableSortList table={table} align="end" disabled={isPending} />
        </TableToolbar>
        {isPending ? (
          <span role="status" className="sr-only">
            {t`Loading documents…`}
          </span>
        ) : null}
      </DataTable>
      <ListTruncationNotice total={total} cap={PAGE_MAX_OFFSET} />
    </div>
  );
}
