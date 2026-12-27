"use client";

import { useCallback, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useLingui } from "@lingui/react/macro";

import { PAGE_MAX_OFFSET } from "@hvelv/shared/api/pagination";
import { Badge } from "@hvelv/ui/components/badge";
import { Button } from "@hvelv/ui/components/button";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { TableSectionHeader } from "@hvelv/ui/components/dataTable/sectionHeader";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { TableToolbar } from "@hvelv/ui/components/dataTable/toolbar";
import { Eye, FileDown, Upload } from "@hvelv/ui/components/icons";
import { Skeleton } from "@hvelv/ui/components/skeleton";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { VisitsTableEmptyState } from "@/components/common/dataTableEmptyStates";
import { DataTableErrorBanner } from "@/components/common/dataTableStatus";
import { ExpandRowCell } from "@/components/common/ExpandRowCell";
import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { ListTruncationNotice } from "@/components/common/ListTruncationNotice";
import { VerifiedFilterButton } from "@/components/common/VerifiedFilterButton";
import { viewerVisitColumn } from "@/components/common/visitTableColumns";
import type { CollectVisit } from "@/features/analytics/server/queries/visits/visitors/getCollectVisits";
import {
  useResetPageBeyondCount,
  useServedPage,
  useVerifiedFilterKey,
} from "@/features/content";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { useTableSortState } from "@/hooks/query/useTableUrlState";
import { cvKeys, cvVerifiedKey } from "@/lib/constants/tableQueryKeys";
import type { OrgScope } from "@/lib/query/orgScope";
import { toggleSetValue } from "@/lib/utils/toggleSetValue";

import useCollectVisits from "../../../hooks/query/overview/useCollectVisits";
import { useVisitParams } from "../../../hooks/visits/useVisitParams";
import { VisitUploadsList } from "./VisitUploadsList";

const ExportCollectVisitsDialog = dynamic(
  () =>
    import("@/features/content").then((mod) => mod.ExportCollectVisitsDialog),
  { ssr: false },
);

type Props = OrgScope & {
  linkId?: string | undefined;
  showHeader?: boolean | undefined;
  enabled?: boolean | undefined;
  refreshInterval?: number | undefined;
};

export function CollectVisitsTable({
  organizationSlug,
  organizationId,
  linkId,
  showHeader = true,
  enabled = true,
  refreshInterval = 60000,
}: Props) {
  const { t } = useLingui();
  const exportTz = useResolvedTimezone();
  const keys = cvKeys(linkId);
  const verifiedKey = cvVerifiedKey(linkId);
  const { page, setPage, perPage, viewer } = useVisitParams(keys);
  const { sortParam } = useTableSortState(keys.sort, [
    { id: "viewedAt", desc: true },
  ]);
  const verified = useVerifiedFilterKey(verifiedKey, keys.page);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [exportOpen, setExportOpen] = useState(false);

  const {
    visits,
    total,
    pageCount,
    servedPage,
    isPlaceholderData,
    isPending,
    isFetching,
    error,
    refetch,
  } = useCollectVisits({
    organizationSlug,
    organizationId,
    linkId,
    page,
    perPage,
    viewer,
    sort: sortParam,
    verifiedOnly: verified.isActive,
    enabled,
    refreshInterval,
  });

  useServedPage(servedPage, page, setPage, isPlaceholderData);
  useResetPageBeyondCount(page, pageCount, setPage, undefined, {
    enabled: !isPending,
  });

  const showLink = !linkId;
  const showSkeleton = isPending && visits.length === 0;

  const toggle = useCallback((viewId: string) => {
    setOpen((prev) => {
      return toggleSetValue(prev, viewId);
    });
  }, []);

  const onOpenChange = useCallback((rows: Set<string>) => {
    setOpen(rows);
  }, []);

  const columns = useMemo<ColumnDef<CollectVisit>[]>(() => {
    const cols: ColumnDef<CollectVisit>[] = [
      viewerVisitColumn<CollectVisit>(
        {
          viewer: t`Viewer`,
          filterPlaceholder: t`Filter by viewer...`,
        },
        { size: 320, filterKey: keys.viewer, organizationSlug },
      ),
    ];

    if (showLink) {
      cols.push({
        id: "linkName",
        accessorKey: "linkName",
        size: 200,
        minSize: 140,
        maxSize: 280,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Collect link`} />
        ),
        cell: ({ row }) => (
          <span className="text-foreground text-sm">
            {row.original.linkName || t`Untitled Link`}
          </span>
        ),
        enableColumnFilter: false,
        enableSorting: true,
        sortFn: (rowA, rowB) => {
          const a = rowA.original.linkName || "";
          const b = rowB.original.linkName || "";
          return a.localeCompare(b);
        },
      });
    }

    cols.push(
      {
        id: "uploadCount",
        meta: { align: "center" },
        accessorKey: "uploadCount",
        size: 160,
        minSize: 140,
        maxSize: 200,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Files uploaded`} />
        ),
        cell: ({ row }) => {
          const visit = row.original;
          const count = visit.uploadCount;
          if (count <= 0) {
            return <span className="text-muted-foreground text-sm">-</span>;
          }

          const isOpen = open.has(visit.viewId);

          return (
            <div className="flex items-center gap-2">
              <ExpandRowCell
                isExpanded={isOpen}
                canExpand
                onToggle={(e) => {
                  e.stopPropagation();
                  toggle(visit.viewId);
                }}
              />
              <Badge variant="secondary" size="xs" className="gap-1">
                <Upload className="h-3 w-3" />
                {count}
              </Badge>
            </div>
          );
        },
        enableColumnFilter: false,
        enableSorting: false,
      },
      {
        id: "viewedAt",
        accessorKey: "viewedAt",
        size: 150,
        minSize: 130,
        maxSize: 180,
        header: ({ column }) => (
          <div className="flex w-full justify-center">
            <TableColumnHeader column={column} label={t`Opened at`} />
          </div>
        ),
        cell: ({ row }) => (
          <div className="flex w-full justify-center">
            <FormattedDateTime
              date={row.original.viewedAt}
              className="text-muted-foreground text-sm"
            />
          </div>
        ),
        enableColumnFilter: false,
        enableSorting: true,
        sortFn: (rowA, rowB) =>
          new Date(rowA.original.viewedAt).getTime() -
          new Date(rowB.original.viewedAt).getTime(),
      },
    );

    return cols;
  }, [keys.viewer, open, showLink, toggle, organizationSlug, t]);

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
    },
    queryKeys: keys,
  });

  const hasFilters =
    table.state.columnFilters.length > 0 ||
    Boolean(table.state.globalFilter) ||
    verified.isActive;

  const header = showHeader ? (
    <div className="mb-4 flex items-center justify-between gap-2">
      <TableSectionHeader
        icon={Eye}
        title={t`Visits`}
        count={total}
        countSkeleton={showSkeleton}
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
          disabled={showSkeleton}
          onClick={() => setExportOpen(true)}
        />
        {exportOpen ? (
          <ExportCollectVisitsDialog
            rowCount={total}
            onOpenChange={setExportOpen}
            timezone={exportTz}
            verifiedOnly={verified.isActive}
            viewer={viewer}
            linkId={linkId}
            sort={sortParam}
          />
        ) : null}
      </div>
    </div>
  ) : (
    <h4 className="text-foreground mb-4 text-sm font-medium">
      {t`Visits`}{" "}
      {showSkeleton ? (
        <Skeleton className="inline-block h-4 w-8 align-middle" />
      ) : (
        `(${total})`
      )}
    </h4>
  );

  return (
    <>
      {header}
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
        aria-busy={showSkeleton || isFetching || undefined}
        isLoading={showSkeleton}
        skeletonRowCount={perPage}
        emptyState={
          error ? null : <VisitsTableEmptyState hasActiveFilters={hasFilters} />
        }
        enableExpanding
        expandedRows={open}
        onExpandedRowsChange={onOpenChange}
        renderExpandedRow={(row) => {
          const visit = row.original;
          if (!open.has(visit.viewId) || visit.uploads.length === 0) {
            return null;
          }

          return (
            <VisitUploadsList
              organizationSlug={organizationSlug}
              uploads={visit.uploads}
            />
          );
        }}
        getRowId={(row) => row.viewId}
      >
        <TableToolbar table={table} disabled={showSkeleton}>
          <VerifiedFilterButton filter={verified} />
        </TableToolbar>
        {showSkeleton ? (
          <span role="status" className="sr-only">
            {t`Loading visits…`}
          </span>
        ) : null}
      </DataTable>
      <ListTruncationNotice total={total} cap={PAGE_MAX_OFFSET} />
    </>
  );
}
