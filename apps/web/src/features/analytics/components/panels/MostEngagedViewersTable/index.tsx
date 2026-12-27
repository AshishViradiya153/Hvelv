"use client";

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
import { useAnalyticsChartMessages } from "@/features/analytics/components/useAnalyticsChartMessages";
import useEngagedViewers from "@/features/analytics/hooks/query/overview/useEngagedViewers";
import type { OrgScope } from "@/lib/query/orgScope";

import { downloadEngagedViewersCsv } from "./exportCsv";
import { useEngagedViewerColumns } from "./useEngagedViewerColumns";

type TopViewersProps = OrgScope & {
  documentId: string;
  versionNumbers?: number[] | null | undefined;
  since?: number | undefined;
  until?: number | undefined;
  excludeInternal?: boolean | undefined;
  viewerEmails?: string[] | undefined;
  verifiedOnly?: boolean | undefined;
  dataroomId?: string | undefined;
  groupId?: string | undefined;
  linkId?: string | undefined;
  enabled?: boolean | undefined;
};

export function MostEngagedViewersTable({
  organizationSlug,
  organizationId,
  documentId,
  versionNumbers,
  since,
  until,
  excludeInternal,
  viewerEmails,
  verifiedOnly,
  dataroomId,
  groupId,
  linkId,
  enabled,
}: TopViewersProps) {
  const { t } = useLingui();
  const messages = useAnalyticsChartMessages();

  const { viewers, total, isPending, isFetching, error, refetch } =
    useEngagedViewers({
      organizationSlug,
      organizationId,
      documentId,
      versionNumbers,
      since,
      until,
      excludeInternal,
      viewerEmails,
      verifiedOnly,
      dataroomId,
      groupId,
      linkId,
      enabled,
    });

  const columns = useEngagedViewerColumns({ organizationSlug });
  const { table } = useDataTable({
    data: viewers,
    columns,
    pageCount: 1,
    manualSorting: false,
    manualFiltering: false,
    shallow: false,
    initialState: {
      sorting: [{ id: "views", desc: true }],
    },
    queryKeys: {
      page: "engagedViewersPage",
      perPage: "engagedViewersPerPage",
      sort: "engagedViewersSort",
    },
  });

  return (
    <div className="space-y-4">
      <div className="mb-4 flex items-center justify-between gap-2">
        <TableSectionHeader
          icon={Users}
          title={t`Most engaged viewers`}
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
            disabled={isPending || viewers.length === 0}
            onClick={() =>
              downloadEngagedViewersCsv(viewers, messages.translate, total)
            }
          />
        </div>
      </div>
      {error ? (
        <DataTableErrorBanner
          error={error}
          hasRows={viewers.length > 0}
          fallback={t`Engaged viewers could not be loaded.`}
          onRetry={() => void refetch()}
        />
      ) : null}

      <DataTable
        table={table}
        hidePagination
        aria-busy={isPending || isFetching || undefined}
        isLoading={isPending && viewers.length === 0}
        skeletonRowCount={5}
        emptyState={error ? null : <VisitsTableEmptyState />}
        getRowId={(row) => row.viewerId ?? row.viewerEmail ?? "anonymous"}
      >
        <TableToolbar table={table} disabled={isPending}>
          <TableSortList table={table} align="end" disabled={isPending} />
        </TableToolbar>
        {isPending ? (
          <span role="status" className="sr-only">
            {t`Loading engaged viewers…`}
          </span>
        ) : null}
      </DataTable>
    </div>
  );
}
