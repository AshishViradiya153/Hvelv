"use client";

import { useCallback, useMemo, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { ArrowUpRight } from "@hvelv/ui/components/icons";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { VisitsTableEmptyState } from "@/components/common/dataTableEmptyStates";
import { DataTableErrorBanner } from "@/components/common/dataTableStatus";
import { ExpandRowCell } from "@/components/common/ExpandRowCell";
import { HoverPrefetchLink as Link } from "@/components/common/HoverPrefetchLink";
import {
  completionVisitColumn,
  downloadedVisitColumn,
  durationVisitColumn,
  viewedAtVisitColumn,
} from "@/components/common/visitTableColumns";
import {
  useRoomVisitDocs,
  ViewAnalyticsPanel as ViewAnalytics,
} from "@/features/analytics";
import type { RoomVisitDocVisit } from "@/features/analytics/server";
import { DocumentTypeIcon } from "@/features/documents";
import { useOrgIdentity } from "@/features/organization";
import { getDataroomDocDetailUrl } from "@/lib/utils/routes/dataroomRoutes";
import { toggleSetValue } from "@/lib/utils/toggleSetValue";

interface RecentVisitDocsTableProps {
  organizationSlug: string;
  dataroomId: string;
  viewId: string;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
}

export function RecentVisitDocumentsTable({
  organizationSlug,
  dataroomId,
  viewId,
  startDate,
  endDate,
}: RecentVisitDocsTableProps) {
  const { organizationId } = useOrgIdentity();
  const { t, i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());

  const toggleRow = useCallback((id: string) => {
    setExpandedRows((prev) => {
      return toggleSetValue(prev, id);
    });
  }, []);

  const {
    visits,
    total,
    pageCount,
    perPage,
    isPending,
    isFetching,
    error,
    refetch,
  } = useRoomVisitDocs({
    organizationSlug,
    organizationId,
    dataroomId,
    viewId,
    startDate,
    endDate,
  });

  const columns = useMemo<ColumnDef<RoomVisitDocVisit>[]>(
    () => [
      {
        id: "expand",
        meta: { align: "center" },
        size: 50,
        minSize: 50,
        maxSize: 50,
        header: () => null,
        cell: ({ row }) => {
          const visit = row.original;
          return (
            <ExpandRowCell
              isExpanded={expandedRows.has(visit.viewId)}
              canExpand
              onToggle={(e) => {
                e.stopPropagation();
                toggleRow(visit.viewId);
              }}
            />
          );
        },
        enableSorting: false,
        enableHiding: false,
      },
      {
        id: "document",
        accessorKey: "documentName",
        size: 280,
        minSize: 180,
        maxSize: 9999,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Document`} />
        ),
        cell: ({ row }) => {
          const visit = row.original;
          const documentUrl = getDataroomDocDetailUrl(
            organizationSlug,
            dataroomId,
            visit.documentId,
          );
          return (
            <Link
              href={documentUrl}
              className="group flex min-w-0 items-center gap-2 underline-offset-3 hover:underline hover:decoration-dotted"
              onClick={(e) => e.stopPropagation()}
            >
              <DocumentTypeIcon
                value={visit.documentContentType ?? visit.documentType}
                className=""
                size={20}
              />
              <ScrollText>{visit.documentName}</ScrollText>
              <ArrowUpRight className="text-muted-foreground h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
          );
        },
        enableSorting: false,
      },
      durationVisitColumn<RoomVisitDocVisit>(t`View Duration`, t`N/A`, {
        size: 160,
        enableSorting: false,
      }),
      completionVisitColumn<RoomVisitDocVisit>(t`Completion`, t`N/A`, {
        size: 120,
        ringSize: 36,
        enableSorting: false,
      }),
      downloadedVisitColumn<RoomVisitDocVisit>(t`Downloaded`, {
        enableSorting: false,
        downloadedFromDataroom: t`Dataroom`,
        downloadedFromDocumentLink: t`Document Link`,
        translate: tr,
      }),
      viewedAtVisitColumn<RoomVisitDocVisit>(t`Viewed At`, {
        enableSorting: false,
      }),
    ],
    [dataroomId, expandedRows, organizationSlug, t, toggleRow, tr],
  );

  const { table } = useDataTable({
    data: visits,
    columns,
    pageCount: Math.max(pageCount, 1),
    shallow: true,
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: perPage,
      },
    },
    queryKeys: {
      page: `drvdPage_${viewId}`,
      perPage: `drvdPerPage_${viewId}`,
      sort: `drvdSort_${viewId}`,
    },
  });

  return (
    <>
      {error ? (
        <DataTableErrorBanner
          error={error}
          hasRows={visits.length > 0}
          fallback={t`Document visits could not be loaded.`}
          onRetry={() => void refetch()}
        />
      ) : null}
      <DataTable
        table={table}
        aria-busy={isPending || isFetching || undefined}
        isLoading={isPending && visits.length === 0}
        skeletonRowCount={3}
        emptyState={error ? null : <VisitsTableEmptyState isDataroom />}
        hidePagination={total <= perPage}
        showLastPage={false}
        enableExpanding
        expandedRows={expandedRows}
        onExpandedRowsChange={setExpandedRows}
        renderExpandedRow={(row) => {
          const visit = row.original;
          return (
            <div key={visit.viewId} className="border-border border-t pt-4">
              <ViewAnalytics
                organizationSlug={organizationSlug}
                documentId={visit.documentId}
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
            </div>
          );
        }}
        getRowId={(row) => row.viewId}
      >
        {isPending ? (
          <span role="status" className="sr-only">
            {t`Loading document visits…`}
          </span>
        ) : null}
      </DataTable>
    </>
  );
}
