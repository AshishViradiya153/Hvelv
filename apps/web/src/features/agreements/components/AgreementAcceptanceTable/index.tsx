"use client";

import { useLingui } from "@lingui/react/macro";

import { TableSectionHeader } from "@hvelv/ui/components/dataTable/sectionHeader";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { Stamp } from "@hvelv/ui/components/icons";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";

import { AgreementAcceptanceEmpty } from "@/components/common/dataTableEmptyStates";
import { DataTableErrorBanner } from "@/components/common/dataTableStatus";
import { useAgreementAcceptances } from "@/features/agreements/hooks/useAgreementAcceptances";
import { useResetPageBeyondCount } from "@/features/content";
import {
  useTablePageState,
  useTablePerPageState,
} from "@/hooks/query/useTableUrlState";

import { useAgreementColumns } from "./useAgreementColumns";

const ACCEPTANCES_PAGE_KEY = "acceptancesPage";
const ACCEPTANCES_PER_PAGE_KEY = "acceptancesPerPage";
const ACCEPTANCES_PER_PAGE = 10;

interface AcceptanceTableProps {
  organizationSlug: string;
  organizationId: string;
  documentId: string;
}

export function AgreementAcceptanceTable({
  organizationSlug,
  organizationId,
  documentId,
}: AcceptanceTableProps) {
  const { t } = useLingui();

  const { page, setPage } = useTablePageState(ACCEPTANCES_PAGE_KEY);
  const perPage = useTablePerPageState(
    ACCEPTANCES_PER_PAGE_KEY,
    ACCEPTANCES_PER_PAGE,
  );

  const {
    acceptances,
    total,
    pageCount,
    isPending,
    isFetching,
    error,
    refetch,
  } = useAgreementAcceptances({
    organizationSlug,
    organizationId,
    documentId,
    page,
    perPage,
  });

  // Skip the reset while pending; pageCount is still a placeholder.
  useResetPageBeyondCount(page, isPending ? page : pageCount, setPage);

  const columns = useAgreementColumns();

  const { table } = useDataTable({
    data: acceptances,
    columns,
    pageCount: Math.max(pageCount, 1),
    shallow: false,
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: perPage,
      },
    },
    queryKeys: {
      page: ACCEPTANCES_PAGE_KEY,
      perPage: ACCEPTANCES_PER_PAGE_KEY,
    },
  });

  return (
    <div>
      <TableSectionHeader
        icon={Stamp}
        title={t`Agreement activity`}
        count={total}
        countSkeleton={isPending}
      />
      {error ? (
        <DataTableErrorBanner
          error={error}
          hasRows={acceptances.length > 0}
          fallback={t`Agreement activity could not be loaded.`}
          onRetry={() => void refetch()}
        />
      ) : null}
      <DataTable
        table={table}
        aria-busy={isPending || isFetching || undefined}
        isLoading={isPending && acceptances.length === 0}
        skeletonRowCount={perPage}
        emptyState={error ? null : <AgreementAcceptanceEmpty />}
      >
        {isPending ? (
          <span role="status" className="sr-only">
            {t`Loading agreement activity…`}
          </span>
        ) : null}
      </DataTable>
    </div>
  );
}
