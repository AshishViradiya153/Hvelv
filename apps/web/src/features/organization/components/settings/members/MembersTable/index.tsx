"use client";

import { useCallback, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import type { MemberRole } from "@hvelv/db/enums";
import { PAGE_MAX_OFFSET } from "@hvelv/shared/api/pagination";
import {
  TableActionBar,
  TableActionBarAction,
  TableActionBarSelection,
} from "@hvelv/ui/components/dataTable/actionBar";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { TableToolbar } from "@hvelv/ui/components/dataTable/toolbar";
import { UserMinus } from "@hvelv/ui/components/icons";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";

import { MembersTableEmptyState } from "@/components/common/dataTableEmptyStates";
import { DataTableErrorBanner } from "@/components/common/dataTableStatus";
import { ListTruncationNotice } from "@/components/common/ListTruncationNotice";
import { TableActiveFiltersBar } from "@/components/common/TableActiveFiltersBar";
import { useCurrentUser } from "@/features/auth";
import {
  useDateFilter,
  useDateItems,
  useMultiSelectActiveItems,
} from "@/features/content";
import {
  MEMBERS_JOINED_FROM_KEY,
  MEMBERS_JOINED_TO_KEY,
  MEMBERS_PAGE_KEY,
  MEMBERS_PER_PAGE_KEY,
  MEMBERS_SORT_KEY,
} from "@/features/organization/shared/members";
import { useMembersTableData } from "@/features/organization/shared/members/membersClient.ts";
import { voidCallback } from "@/lib/utils/voidCallback";

import { MembersFiltersButton } from "../MembersFiltersButton";
import { BulkRemoveDialog } from "./dialogs/BulkRemoveDialog";
import { RecoveryCodeDialog } from "./dialogs/RecoveryCodeDialog";
import { RemoveMemberDialog } from "./dialogs/RemoveMemberDialog";
import { TransferOwnershipDialog } from "./dialogs/TransferOwnershipDialog";
import { useMemberActions } from "./useMemberActions";
import { useMemberColumns } from "./useMemberColumns";

interface MembersTableProps {
  organizationSlug: string;
  organizationId: string;
  onMutate?: (() => void) | undefined;
  currentUserRole?: MemberRole | null | undefined;
  canManageRecoveryCode?: boolean | undefined;
}

export function MembersTable({
  organizationSlug,
  organizationId,
  onMutate,
  currentUserRole,
  canManageRecoveryCode = false,
}: MembersTableProps) {
  const { t } = useLingui();
  const {
    members,
    pageCount,
    perPage,
    total,
    roles,
    toggleRole,
    clearRoles,
    isPending,
    isFetching,
    error,
    refetch,
  } = useMembersTableData(organizationSlug, true, organizationId);
  const allRoles = [
    { id: "member", label: t`Member`, name: t`Member` },
    { id: "admin", label: t`Admin`, name: t`Admin` },
    { id: "owner", label: t`Owner`, name: t`Owner` },
  ];
  const joinedDateFilter = useDateFilter({
    keys: {
      from: MEMBERS_JOINED_FROM_KEY,
      to: MEMBERS_JOINED_TO_KEY,
    },
  });
  const joinedDateItems = useDateItems(joinedDateFilter, {
    id: "members-joined",
    dateLabel: t`Joined`,
    removeTooltip: t`Remove joined date filter`,
  });
  const roleItems = useMultiSelectActiveItems({
    chipIdPrefix: "members-role",
    enabled: true,
    values: roles,
    options: allRoles.map((role) => ({ id: role.id, name: role.name })),
    removeTooltip: t`Remove role filter`,
    onRemove: toggleRole,
  });
  const { data: currentUser } = useCurrentUser();

  const actions = useMemberActions({
    organizationId,
    organizationSlug,
    onMutate,
    currentUserRole,
    currentUserEmail: currentUser?.email,
  });

  const [recoveryMember, setRecoveryMember] = useState<
    (typeof members)[number] | null
  >(null);

  const columns = useMemberColumns({
    canEditRole: actions.canEditRole,
    canRemoveMembers: actions.canRemoveMembers,
    isOwner: currentUserRole === "owner",
    canManageRecoveryCode,
    currentUserEmail: currentUser?.email,
    isPending: actions.isPending,
    handleUpdateRole: voidCallback(actions.handleUpdateRole),
    handleRemoveClick: actions.handleRemoveClick,
    handleTransferClick: actions.handleTransferClick,
    handleRecoveryClick: setRecoveryMember,
  });

  const { table } = useDataTable({
    data: members,
    columns,
    pageCount,
    shallow: false,
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: perPage,
      },
      sorting: [{ id: "user", desc: false }],
      columnPinning: { start: [], end: ["actions"] },
    },
    queryKeys: {
      page: MEMBERS_PAGE_KEY,
      perPage: MEMBERS_PER_PAGE_KEY,
      sort: MEMBERS_SORT_KEY,
    },
    getRowId: (row) => row.id,
    enableRowSelection: (row) => {
      const currentRole = row.original.role;
      return currentRole !== "owner";
    },
  });

  const selectedMemberCount = table.getFilteredSelectedRowModel().rows.length;
  const isRemovingSelf =
    actions.selectedMember != null &&
    currentUser?.email === actions.selectedMember.user.email;

  const handleBulkRemoveClick = useCallback(() => {
    actions.handleBulkRemoveClick(table);
  }, [actions, table]);

  return (
    <>
      <ListTruncationNotice total={total} cap={PAGE_MAX_OFFSET} />
      {error ? (
        <DataTableErrorBanner
          error={error}
          hasRows={members.length > 0}
          fallback={t`Members could not be loaded.`}
          onRetry={() => void refetch()}
        />
      ) : null}
      <DataTable
        table={table}
        aria-busy={isPending || isFetching || undefined}
        isLoading={isPending && members.length === 0}
        skeletonRowCount={perPage}
        emptyState={
          error ? null : (
            <MembersTableEmptyState
              hasActiveFilters={
                table.state.columnFilters.length > 0 ||
                Boolean(table.state.globalFilter) ||
                roles.length > 0 ||
                joinedDateFilter.isActive
              }
            />
          )
        }
        actionBar={
          actions.canRemoveMembers ? (
            <TableActionBar table={table}>
              <TableActionBarSelection table={table} />
              <TableActionBarAction
                variant="outline-destructive"
                size="icon"
                tooltip={t`Remove selected`}
                onClick={handleBulkRemoveClick}
                disabled={actions.isPending}
                icon={<UserMinus className="h-4 w-4" />}
              />
            </TableActionBar>
          ) : undefined
        }
      >
        <TableToolbar table={table} disabled={isPending}>
          <MembersFiltersButton
            dateFilter={joinedDateFilter}
            roles={allRoles}
            selectedRoleIds={roles}
            onToggleRole={toggleRole}
            onClearAll={() => {
              joinedDateFilter.clearDateFilter();
              clearRoles();
            }}
            disabled={isPending}
          />
        </TableToolbar>
        {isPending ? (
          <span role="status" className="sr-only">
            {t`Loading members…`}
          </span>
        ) : null}
      </DataTable>
      <TableActiveFiltersBar
        items={[...joinedDateItems, ...roleItems]}
        onClearAll={() => {
          joinedDateFilter.clearDateFilter();
          clearRoles();
        }}
        filtersTooltip={t`Active filters applied to members`}
        stackAboveActionBar={
          table.getFilteredSelectedRowModel().rows.length > 0
        }
      />

      <RemoveMemberDialog
        open={actions.isRemoveOpen}
        onOpenChange={(open) => {
          actions.setRemoveOpen(open);
          if (!open) {
            actions.setSelectedMember(null);
          }
        }}
        member={actions.selectedMember}
        members={members}
        organizationId={organizationId}
        isPending={actions.isPending}
        isRemovingSelf={isRemovingSelf}
        onConfirm={actions.handleRemove}
      />

      <BulkRemoveDialog
        open={actions.isBulkRemoveOpen}
        onOpenChange={actions.setBulkRemoveOpen}
        count={selectedMemberCount}
        isPending={actions.isPending}
        onConfirm={() => actions.handleBulkRemove(table)}
      />

      <RecoveryCodeDialog
        key={recoveryMember?.user.id ?? "closed"}
        open={recoveryMember != null}
        onOpenChange={(open) => {
          if (!open) setRecoveryMember(null);
        }}
        organizationId={organizationId}
        member={recoveryMember}
      />

      <TransferOwnershipDialog
        open={actions.isTransferOpen}
        onOpenChange={(open) => {
          actions.setTransferOpen(open);
          if (!open) {
            actions.setTransferTarget(null);
          }
        }}
        transferTarget={actions.transferTarget}
        isPending={actions.isPending}
        onConfirm={actions.handleTransferOwnership}
      />
    </>
  );
}
