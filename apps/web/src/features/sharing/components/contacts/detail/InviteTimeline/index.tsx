"use client";

import { useLingui } from "@lingui/react/macro";

import { TableSectionHeader } from "@hvelv/ui/components/dataTable/sectionHeader";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { TableToolbar } from "@hvelv/ui/components/dataTable/toolbar";
import { Mail } from "@hvelv/ui/components/icons";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";

import { ViewerInvitesEmpty } from "@/components/common/dataTableEmptyStates";
import { DataTableErrorBanner } from "@/components/common/dataTableStatus";

import { Dialogs } from "./Dialogs";
import { useInviteTimeline } from "./useInviteTimeline";
import { useInviteTimelineColumns } from "./useInviteTimelineColumns";

interface InviteTimelineProps {
  organizationSlug: string;
  organizationId: string;
  viewerId: string;
  viewerEmail: string;
}

export function InviteTimeline({
  organizationSlug,
  organizationId,
  viewerId,
  viewerEmail,
}: InviteTimelineProps) {
  const { t } = useLingui();
  const data = useInviteTimeline({
    organizationSlug,
    organizationId,
    viewerId,
  });

  const columns = useInviteTimelineColumns({
    invitations: data.invitations,
    inviteGate: data.inviteGate,
    busyRecipientId: data.busyRecipientId,
    recipientStatusLabels: data.recipientStatusLabels,
    setPendingAction: data.setPendingAction,
    setDeleteRecipientId: data.setDeleteRecipientId,
  });

  const { table } = useDataTable({
    data: data.invitations,
    columns,
    pageCount: 1,
    manualSorting: false,
    manualFiltering: false,
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: 10000,
      },
      sorting: [{ id: "lastSentAt", desc: true }],
      columnPinning: { start: [], end: ["actions"] },
    },
    queryKeys: {
      sort: `viewerInvitesSort-${viewerId}`,
    },
  });

  const hasActiveFilters =
    table.state.columnFilters.length > 0 || Boolean(table.state.globalFilter);

  return (
    <>
      <TableSectionHeader
        icon={Mail}
        title={t`Link invitations`}
        count={
          data.invitations.length > 0 ? data.invitations.length : undefined
        }
        className="mb-4"
      />
      {data.error ? (
        <DataTableErrorBanner
          error={data.error}
          hasRows={data.invitations.length > 0}
          fallback={t`Link invitations could not be loaded.`}
          onRetry={() => {
            void data.refetch();
          }}
        />
      ) : null}
      <DataTable
        table={table}
        aria-busy={data.isPending || undefined}
        isLoading={data.isPending}
        emptyState={
          data.error ? null : (
            <ViewerInvitesEmpty hasActiveFilters={hasActiveFilters} />
          )
        }
      >
        <TableToolbar table={table} disabled={data.isPending} />
      </DataTable>

      <Dialogs
        viewerEmail={viewerEmail}
        pendingAction={data.pendingAction}
        onPendingActionChange={data.setPendingAction}
        busyRecipientId={data.busyRecipientId}
        recipientToDelete={data.recipientToDelete}
        onRecipientToDeleteChange={data.setDeleteRecipientId}
        onRevoke={data.handleRevoke}
        onRemind={data.handleRemind}
        onResend={data.handleResend}
        onConfirmDelete={data.confirmDelete}
        limitDialog={data.inviteGate.LimitDialog}
      />
    </>
  );
}
