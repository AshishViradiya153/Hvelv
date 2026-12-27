"use client";

import { useCallback, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Plural, useLingui } from "@lingui/react/macro";

import { Badge } from "@hvelv/ui/components/badge";
import { Button } from "@hvelv/ui/components/button";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { TableSectionHeader } from "@hvelv/ui/components/dataTable/sectionHeader";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { TableToolbar } from "@hvelv/ui/components/dataTable/toolbar";
import {
  Database,
  FileDown,
  FileText,
  Inbox,
  Upload,
} from "@hvelv/ui/components/icons";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { VisitsTableEmptyState } from "@/components/common/dataTableEmptyStates";
import { DataTableErrorBanner } from "@/components/common/dataTableStatus";
import { ExpandRowCell } from "@/components/common/ExpandRowCell";
import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { HoverPrefetchLink as Link } from "@/components/common/HoverPrefetchLink";
import { NOT_MEASURED, VisitUploadsList } from "@/features/analytics";
import {
  CONTACT_VISITS_MAX_PER_PAGE,
  CONTACT_VISITS_PAGE_KEY,
  CONTACT_VISITS_PER_PAGE,
  CONTACT_VISITS_PER_PAGE_KEY,
  CONTACT_VISITS_SORT_KEY,
  getListPerPageParser,
  listPageParser,
  useViewerVisitsTableData,
} from "@/features/content";
import type { ViewerVisit } from "@/features/content/server";
import { DocumentTypeIcon } from "@/features/documents";
import { useOrg } from "@/features/organization";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { cvKeys, QUERY_KEYS } from "@/lib/constants/tableQueryKeys";
import { roomPageUrl } from "@/lib/utils";
import { getOrgDocDetailUrl } from "@/lib/utils/routes/orgDocumentsRoutes";
import { getOrgLinkDetailUrl } from "@/lib/utils/routes/orgLinkRoutes";
import { formatDuration } from "@/lib/utils/text/format";
import { toggleSetValue } from "@/lib/utils/toggleSetValue";

const ExportContactVisitsDialog = dynamic(
  () =>
    import("@/features/content").then((mod) => mod.ExportContactVisitsDialog),
  { ssr: false },
);

interface ViewerVisitsTableProps {
  organizationSlug: string;
  viewerId: string;
  viewerEmail?: string | null | undefined;
  viewerName?: string | null | undefined;
  visitCount?: number | undefined;
  isLoading?: boolean | undefined;
}

export function ViewerVisitsTable({
  organizationSlug,
  viewerId,
  viewerEmail,
  viewerName,
  visitCount,
  isLoading = false,
}: ViewerVisitsTableProps) {
  const { organizationId } = useOrg();
  const { t } = useLingui();
  const exportTimeZone = useResolvedTimezone();
  const [exportOpen, setExportOpen] = useState(false);
  const [open, setOpen] = useState<Set<string>>(new Set());

  const {
    visits,
    total,
    pageCount,
    perPage,
    sortParam,
    contentName,
    isPending,
    isFetching,
    error,
    refetch,
    durationsIncomplete,
  } = useViewerVisitsTableData({
    organizationSlug,
    viewerId,
    organizationId,
  });

  const rowsPending = isLoading || isPending;

  const toggle = useCallback((rowId: string) => {
    setOpen((prev) => {
      return toggleSetValue(prev, rowId);
    });
  }, []);

  const contentHref = useCallback(
    (visit: ViewerVisit): string | null => {
      const email = viewerEmail?.trim();
      const roomViewer = viewerName?.trim() || email;
      switch (visit.contentType) {
        case "document":
          return getOrgDocDetailUrl(organizationSlug, visit.contentId, {
            tab: "analytics",
            query: email
              ? {
                  [QUERY_KEYS.documentAnalytics.viewerEmails]: email,
                  [QUERY_KEYS.documentVisits.viewer]: email,
                }
              : undefined,
          });
        case "dataroom":
          return roomPageUrl(
            organizationSlug,
            visit.contentId,
            "analytics",
            roomViewer ? { viewer: roomViewer } : undefined,
          );
        case "collect":
          return getOrgLinkDetailUrl(organizationSlug, visit.contentId, {
            tab: "analytics",
            query: email
              ? { [cvKeys(visit.contentId).viewer]: email }
              : undefined,
          });
        default:
          return null;
      }
    },
    [organizationSlug, viewerEmail, viewerName],
  );

  const columns = useMemo<ColumnDef<ViewerVisit>[]>(
    () => [
      {
        id: "contentName",
        accessorKey: "contentName",
        size: 300,
        minSize: 200,
        maxSize: 500,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Content`} />
        ),
        cell: ({ row }) => {
          const visit = row.original;
          const href = contentHref(visit);
          const content = (
            <div className="flex items-center gap-2">
              {visit.contentType === "dataroom" ? (
                <Database className="text-muted-foreground h-4 w-4 shrink-0" />
              ) : visit.contentType === "collect" ? (
                <Inbox className="text-muted-foreground h-4 w-4 shrink-0" />
              ) : (
                <DocumentTypeIcon
                  value={visit.documentContentType ?? visit.documentType}
                  className="text-muted-foreground"
                  size={16}
                />
              )}
              <div className="flex flex-col gap-0.5">
                <span className="text-foreground font-medium underline-offset-3 group-hover:underline group-hover:decoration-dotted">
                  <ScrollText>{visit.contentName}</ScrollText>
                </span>
                <div className="text-muted-foreground text-xs">
                  {t`Last visited`} <FormattedDateTime date={visit.viewedAt} />
                </div>
              </div>
            </div>
          );
          return href ? (
            <Link href={href} className="group block">
              {content}
            </Link>
          ) : (
            content
          );
        },
        enableColumnFilter: true,
        meta: {
          label: t`Content`,
          variant: "text" as const,
          placeholder: t`Filter by content name...`,
        },
      },
      {
        id: "viewDurationTotal",
        meta: { align: "center" },
        accessorKey: "viewDurationTotal",
        size: 150,
        minSize: 100,
        maxSize: 200,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Spent`} />
        ),
        cell: ({ row }) => {
          const visit = row.original;
          const notMeasured = visit.viewDurationTotal === NOT_MEASURED;
          const hasDuration = visit.viewDurationTotal > 0;
          return (
            <span
              className={
                hasDuration ? "text-foreground" : "text-muted-foreground"
              }
            >
              {notMeasured
                ? "-"
                : hasDuration
                  ? formatDuration(visit.viewDurationTotal)
                  : "0s"}
            </span>
          );
        },
        enableSorting: true,
      },
      {
        id: "viewCount",
        meta: { align: "center" },
        accessorKey: "viewCount",
        size: 150,
        minSize: 100,
        maxSize: 200,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Views`} />
        ),
        cell: ({ row }) => {
          const visit = row.original;
          return (
            <span className="text-foreground">{visit.viewCount || 0}</span>
          );
        },
        enableSorting: true,
      },
      {
        id: "downloadedAt",
        meta: { align: "center" },
        accessorKey: "downloadedAt",
        size: 160,
        minSize: 140,
        maxSize: 200,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Last Downloaded`} />
        ),
        cell: ({ row }) => {
          const downloadedAt = row.original.downloadedAt;
          if (!downloadedAt) {
            return (
              <span className="text-muted-foreground text-sm">{t`Never`}</span>
            );
          }
          return (
            <FormattedDateTime
              date={downloadedAt}
              className="text-muted-foreground text-sm"
            />
          );
        },
        enableSorting: true,
      },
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
            return <span className="text-muted-foreground text-sm">0</span>;
          }

          const isOpen = open.has(visit.id);
          return (
            <div className="flex items-center gap-2">
              <ExpandRowCell
                isExpanded={isOpen}
                canExpand
                onToggle={(e) => {
                  e.stopPropagation();
                  toggle(visit.id);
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
    ],
    [contentHref, open, t, toggle],
  );

  const { table } = useDataTable({
    data: visits,
    columns,
    pageCount,
    shallow: false,
    pageParser: listPageParser,
    perPageParser: getListPerPageParser(
      CONTACT_VISITS_PER_PAGE,
      CONTACT_VISITS_MAX_PER_PAGE,
    ),
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: perPage,
      },
      sorting: [{ id: "viewCount", desc: true }],
    },
    queryKeys: {
      page: CONTACT_VISITS_PAGE_KEY,
      perPage: CONTACT_VISITS_PER_PAGE_KEY,
      sort: CONTACT_VISITS_SORT_KEY,
    },
  });

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <TableSectionHeader
            icon={FileText}
            title={t`Content`}
            count={total > 0 ? total : undefined}
            className="mb-0"
          />
          {visitCount !== undefined ? (
            <span className="text-muted-foreground text-sm">
              <Plural value={visitCount} one="# visit" other="# visits" />
            </span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8"
            icon={<FileDown className="size-4" />}
            text={t`Export`}
            onClick={() => setExportOpen(true)}
          />
          {exportOpen ? (
            <ExportContactVisitsDialog
              rowCount={total}
              onOpenChange={setExportOpen}
              viewerId={viewerId}
              timezone={exportTimeZone}
              contentName={contentName}
              sort={sortParam}
            />
          ) : null}
        </div>
      </div>
      {durationsIncomplete ? (
        <p className="text-muted-foreground mb-3 text-xs">
          {t`Duration data is temporarily unavailable for this contact.`}
        </p>
      ) : null}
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
        aria-busy={rowsPending || isFetching || undefined}
        isLoading={rowsPending && visits.length === 0}
        skeletonRowCount={perPage}
        emptyState={
          error ? null : (
            <VisitsTableEmptyState
              isContactDetail
              hasActiveFilters={
                table.state.columnFilters.length > 0 ||
                Boolean(table.state.globalFilter)
              }
            />
          )
        }
        enableExpanding
        expandedRows={open}
        onExpandedRowsChange={setOpen}
        renderExpandedRow={(row) => {
          const visit = row.original;
          if (!open.has(visit.id) || visit.uploads.length === 0) {
            return null;
          }
          return (
            <VisitUploadsList
              organizationSlug={organizationSlug}
              uploads={visit.uploads}
            />
          );
        }}
        getRowId={(row) => row.id}
      >
        <TableToolbar table={table} disabled={rowsPending} />
        {rowsPending && visits.length === 0 ? (
          <span role="status" className="sr-only">
            {t`Loading visits…`}
          </span>
        ) : null}
      </DataTable>
    </>
  );
}
