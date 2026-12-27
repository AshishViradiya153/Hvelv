"use client";

import { useCallback } from "react";
import { useLingui } from "@lingui/react/macro";

import { PAGE_MAX_OFFSET } from "@hvelv/shared/api/pagination";
import {
  TableActionBar,
  TableActionBarAction,
  TableActionBarSelection,
} from "@hvelv/ui/components/dataTable/actionBar";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { TableToolbar } from "@hvelv/ui/components/dataTable/toolbar";
import { Check, Trash2, XCircle } from "@hvelv/ui/components/icons";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";

import { InvitationsEmpty } from "@/components/common/dataTableEmptyStates";
import { DataTableErrorBanner } from "@/components/common/dataTableStatus";
import { ListTruncationNotice } from "@/components/common/ListTruncationNotice";
import { useOrg } from "@/features/organization/hooks/org/directory/useOrg";
import { useRoleDisplay } from "@/features/organization/hooks/org/switcher/useRoleDisplay";
import { useInvitationsTableData } from "@/features/organization/shared/members/invitationsClient.ts";
import { invalidateMembersInvites } from "@/lib/query/invalidation";
import type { OrgScope } from "@/lib/query/orgScope";
import { voidCallback } from "@/lib/utils/voidCallback";

import { BulkInvitationDialog } from "./dialogs/BulkInvitationDialog";
import { CancelInvitationDialog } from "./dialogs/CancelInvitationDialog";
import { DeclineInvitationDialog } from "./dialogs/DeclineInvitationDialog";
import { useInvitationActions } from "./useInvitationActions";
import { useInvitationColumns } from "./useInvitationColumns";

type InvitationsTableProps = OrgScope & {
  onMutate?: (() => void) | undefined;
  isIncoming?: boolean | undefined;
};

export function InvitationsTable({
  organizationSlug,
  organizationId,
  onMutate,
  isIncoming = false,
}: InvitationsTableProps) {
  const { t } = useLingui();
  const {
    invitations,
    pageCount,
    perPage,
    total,
    isPending,
    isFetching,
    error,
    refetch,
    queryKeys,
  } = useInvitationsTableData(
    organizationSlug,
    isIncoming ? "incoming" : "pending",
    organizationId,
  );

  const org = useOrg();
  const canManageMembers = org.can("admin") || org.can("admin");
  const canManageRoles = org.can("admin");

  const afterMutation = useCallback(() => {
    // Scoped invalidate (not a bare refetch) so role/accept/decline can't go stale
    // in the members cache.
    void invalidateMembersInvites(organizationSlug);
    onMutate?.();
  }, [organizationSlug, onMutate]);

  const actions = useInvitationActions({
    organizationSlug,
    isIncoming,
    canManageRoles,
    afterMutation,
  });

  const getRoleDisplay = useRoleDisplay();
  const getRoleLabel = useCallback(
    (role: string) => getRoleDisplay(role).label,
    [getRoleDisplay],
  );

  const columns = useInvitationColumns({
    isIncoming,
    canManageMembers,
    canManageRoles,
    isRolePending: actions.isRolePending,
    isCancelPending: actions.isCancelPending,
    isAcceptPending: actions.isAcceptPending,
    isDeclinePending: actions.isDeclinePending,
    handleUpdateRole: actions.handleUpdateRole,
    handleCancelClick: actions.handleCancelClick,
    handleAccept: voidCallback(actions.handleAccept),
    handleDeclineClick: actions.handleDeclineClick,
  });

  const { table } = useDataTable({
    data: invitations,
    columns,
    pageCount,
    shallow: false,
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: perPage,
      },
      sorting: [{ id: "expiresAt", desc: false }],
      columnPinning: { start: ["select"], end: ["actions"] },
    },
    queryKeys,
    getRowId: (row) => row.id,
  });

  const selectedCount = table.getFilteredSelectedRowModel().rows.length;

  return (
    <>
      <ListTruncationNotice total={total} cap={PAGE_MAX_OFFSET} />
      {error ? (
        <DataTableErrorBanner
          error={error}
          hasRows={invitations.length > 0}
          fallback={
            isIncoming
              ? t`Incoming invitations could not be loaded.`
              : t`Pending invitations could not be loaded.`
          }
          onRetry={() => void refetch()}
        />
      ) : null}
      <DataTable
        table={table}
        aria-busy={isPending || isFetching || undefined}
        isLoading={isPending && invitations.length === 0}
        skeletonRowCount={perPage}
        emptyState={
          error ? null : (
            <InvitationsEmpty
              isIncoming={isIncoming}
              hasActiveFilters={
                table.state.columnFilters.length > 0 ||
                Boolean(table.state.globalFilter)
              }
            />
          )
        }
        actionBar={
          selectedCount > 0 ? (
            <TableActionBar table={table}>
              <TableActionBarSelection table={table} />
              {isIncoming ? (
                <>
                  <TableActionBarAction
                    variant="outline"
                    size="icon"
                    tooltip={t`Accept selected invitations`}
                    onClick={() => actions.handleBulkAcceptClick(table)}
                    disabled={actions.isBulkAcceptPending}
                    icon={<Check className="h-4 w-4" />}
                  />
                  <TableActionBarAction
                    variant="outline"
                    size="icon"
                    tooltip={t`Decline selected invitations`}
                    onClick={() => actions.handleBulkDeclineClick(table)}
                    disabled={actions.isDeclinePending}
                    icon={<XCircle className="h-4 w-4" />}
                  />
                </>
              ) : canManageMembers ? (
                <TableActionBarAction
                  variant="outline-destructive"
                  size="icon"
                  tooltip={t`Cancel selected invitations`}
                  onClick={() => actions.handleBulkCancelClick(table)}
                  disabled={actions.isBulkCancelPending}
                  icon={<Trash2 className="h-4 w-4" />}
                />
              ) : null}
            </TableActionBar>
          ) : undefined
        }
      >
        <TableToolbar table={table} disabled={isPending} />
        {isPending ? (
          <span role="status" className="sr-only">
            {t`Loading invitations…`}
          </span>
        ) : null}
      </DataTable>

      <CancelInvitationDialog
        open={actions.isCancelOpen}
        onOpenChange={(open) => {
          actions.setCancelOpen(open);
          if (!open) {
            actions.setSelectedInvitation(null);
          }
        }}
        invitation={actions.selectedInvitation}
        isPending={actions.isCancelPending}
        onConfirm={actions.handleCancel}
      />

      <DeclineInvitationDialog
        open={actions.isDeclineOpen}
        onOpenChange={(open) => {
          actions.setDeclineOpen(open);
          if (!open) {
            actions.setSelectedInvitation(null);
          }
        }}
        invitation={actions.selectedInvitation}
        isPending={actions.isDeclinePending}
        getRoleLabel={getRoleLabel}
        onConfirm={actions.handleDecline}
      />

      <BulkInvitationDialog
        action="cancel"
        open={actions.isBulkCancelOpen}
        onOpenChange={actions.setBulkCancelOpen}
        count={selectedCount}
        isPending={actions.isBulkCancelPending}
        onConfirm={() => actions.handleBulkCancel(table)}
      />

      <BulkInvitationDialog
        action="decline"
        open={actions.isBulkDeclineOpen}
        onOpenChange={actions.setBulkDeclineOpen}
        count={selectedCount}
        isPending={actions.isBulkDeclinePending}
        onConfirm={() => actions.handleBulkDecline(table)}
      />
    </>
  );
}
