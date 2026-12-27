"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { TableToolbar } from "@hvelv/ui/components/dataTable/toolbar";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import { Separator } from "@hvelv/ui/components/separator";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { VisitsTableEmptyState } from "@/components/common/dataTableEmptyStates";
import { DataTableErrorBanner } from "@/components/common/dataTableStatus";
import { ExpandRowCell } from "@/components/common/ExpandRowCell";
import { VerifiedFilterButton } from "@/components/common/VerifiedFilterButton";
import {
  completionVisitColumn,
  customFieldVisitColumn,
  downloadedVisitColumn,
  durationVisitColumn,
  viewedAtVisitColumn,
  viewerVisitColumn,
} from "@/components/common/visitTableColumns";
import {
  isLinkDocumentType,
  ViewAnalyticsPanel as ViewAnalytics,
} from "@/features/analytics";
import type { LinkVisit } from "@/features/analytics/server";
import type { VerifiedFilter } from "@/features/content";
import { DocumentTypeIcon } from "@/features/documents";
import { CustomFieldResponseView } from "@/features/documents/components";
import { TabLink } from "@/features/organization";
import { useDualExpandedRows } from "@/features/viewer";
import { lvKeys } from "@/lib/constants/tableQueryKeys";

interface LinkVisitsTableProps {
  visits: LinkVisit[];
  pageCount: number;
  perPage?: number | undefined;
  linkId?: string | undefined;
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  verifiedFilter?: VerifiedFilter | undefined;
  hasMultipleDocuments?: boolean | undefined;
  documentType?: string | null | undefined;
  isPending?: boolean | undefined;
  isFetching?: boolean | undefined;
  error?: unknown;
  onRetry?: (() => void) | undefined;
}

export function LinkVisitsTable({
  visits,
  pageCount,
  perPage = 10,
  linkId,
  organizationSlug,
  organizationId,
  verifiedFilter,
  hasMultipleDocuments = false,
  documentType,
  isPending = false,
  isFetching = false,
  error,
  onRetry,
}: LinkVisitsTableProps) {
  const isLinkDocument = isLinkDocumentType(documentType);
  const { t, i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const queryKeys = lvKeys(linkId || "default");
  const {
    analyticsExpandedRows,
    customFieldExpandedRows,
    allExpandedRows,
    toggleAnalyticsExpanded,
    toggleCustomFieldExpanded,
    onExpandedRowsChange,
  } = useDualExpandedRows();

  const columns = useMemo<ColumnDef<LinkVisit>[]>(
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
              isExpanded={analyticsExpandedRows.has(visit.viewId)}
              canExpand={!!visit.documentId}
              onToggle={(e) => {
                e.stopPropagation();
                toggleAnalyticsExpanded(visit.viewId);
              }}
            />
          );
        },
        enableSorting: false,
        enableHiding: false,
      },
      viewerVisitColumn<LinkVisit>(
        {
          viewer: t`Viewer`,
          filterPlaceholder: t`Filter by viewer...`,
        },
        {
          showDataRoom: true,
          filterKey: queryKeys.viewer,
          organizationSlug,
        },
      ),
      ...(isLinkDocument
        ? []
        : [durationVisitColumn<LinkVisit>(t`View Duration`, t`N/A`)]),
      ...(hasMultipleDocuments
        ? [
            {
              id: "document",
              accessorKey: "documentName",
              size: 240,
              minSize: 160,
              maxSize: 9999,
              header: ({ column }) => (
                <TableColumnHeader column={column} label={t`Content`} />
              ),
              cell: ({ row }) => {
                const visit = row.original;
                if (!visit.documentName) {
                  return (
                    <span className="text-muted-foreground text-sm">
                      {t`Removed content`}
                    </span>
                  );
                }
                const inner = (
                  <>
                    <DocumentTypeIcon
                      value={visit.documentContentType ?? visit.documentType}
                      size={18}
                    />
                    <ScrollText className="text-sm">
                      {visit.documentName}
                    </ScrollText>
                  </>
                );
                if (!organizationSlug || !visit.documentId) {
                  return (
                    <span className="flex min-w-0 items-center gap-2">
                      {inner}
                    </span>
                  );
                }
                return (
                  <div role="presentation" onClick={(e) => e.stopPropagation()}>
                    <TabLink
                      organizationSlug={organizationSlug}
                      target={{
                        kind: "document",
                        documentId: visit.documentId,
                        ...(visit.dataRoomId
                          ? { dataroomId: visit.dataRoomId }
                          : {}),
                      }}
                      name={visit.documentName}
                      icon={
                        visit.documentContentType ??
                        visit.documentType ??
                        undefined
                      }
                      className="group flex min-w-0 items-center gap-2 underline-offset-3 hover:underline hover:decoration-dotted"
                    >
                      {inner}
                    </TabLink>
                  </div>
                );
              },
              enableSorting: false,
              enableHiding: false,
            } as ColumnDef<LinkVisit>,
          ]
        : []),
      ...(isLinkDocument
        ? []
        : [completionVisitColumn<LinkVisit>(t`Completion`, t`N/A`)]),
      downloadedVisitColumn<LinkVisit>(t`Downloaded`, {
        downloadedFromDataroom: t`Dataroom`,
        downloadedFromDocumentLink: t`Document Link`,
        translate: tr,
      }),
      viewedAtVisitColumn<LinkVisit>(t`Viewed At`),
      customFieldVisitColumn<LinkVisit>(
        {
          expand: t`Expand custom field response`,
          collapse: t`Collapse custom field response`,
        },
        customFieldExpandedRows,
        toggleCustomFieldExpanded,
      ),
    ],
    [
      analyticsExpandedRows,
      customFieldExpandedRows,
      hasMultipleDocuments,
      isLinkDocument,
      queryKeys.viewer,
      organizationSlug,
      toggleAnalyticsExpanded,
      toggleCustomFieldExpanded,
      t,
      tr,
    ],
  );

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
    queryKeys: {
      page: queryKeys.page,
      perPage: queryKeys.perPage,
      sort: queryKeys.sort,
    },
  });

  const hasActiveFilters =
    table.state.columnFilters.length > 0 ||
    Boolean(table.state.globalFilter) ||
    Boolean(verifiedFilter?.isActive);

  return (
    <>
      {error ? (
        <DataTableErrorBanner
          error={error}
          hasRows={visits.length > 0}
          fallback={t`Visits could not be loaded.`}
          onRetry={onRetry}
        />
      ) : null}
      <DataTable
        table={table}
        aria-busy={isPending || isFetching || undefined}
        isLoading={isPending && visits.length === 0}
        skeletonRowCount={perPage}
        emptyState={
          error ? null : (
            <VisitsTableEmptyState hasActiveFilters={hasActiveFilters} />
          )
        }
        enableExpanding={true}
        expandedRows={allExpandedRows}
        onExpandedRowsChange={onExpandedRowsChange}
        renderExpandedRow={(row) => {
          const visit = row.original;
          if (!linkId || !organizationSlug) return null;

          const showAnalytics = analyticsExpandedRows.has(visit.viewId);
          const showCustomFields = customFieldExpandedRows.has(visit.viewId);

          if (!showAnalytics && !showCustomFields) {
            return null;
          }

          return (
            <div key={visit.viewId} className="border-border border-t pt-4">
              <div className="space-y-6">
                {showAnalytics && (
                  <ViewAnalytics
                    organizationSlug={organizationSlug}
                    organizationId={organizationId}
                    linkId={linkId}
                    viewId={visit.viewId}
                    documentId={visit.documentId}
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
                {showCustomFields && visit.hasCustomFieldResponse && (
                  <CustomFieldResponseView
                    organizationSlug={organizationSlug}
                    organizationId={organizationId}
                    linkId={linkId}
                    viewId={visit.viewId}
                  />
                )}
              </div>
            </div>
          );
        }}
        getRowId={(row) => row.viewId}
      >
        <TableToolbar table={table} disabled={isPending}>
          {verifiedFilter ? (
            <VerifiedFilterButton filter={verifiedFilter} />
          ) : null}
        </TableToolbar>
        {isPending ? (
          <span role="status" className="sr-only">
            {t`Loading visits…`}
          </span>
        ) : null}
      </DataTable>
    </>
  );
}
