"use client";

import { useCallback, useMemo } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { Badge } from "@hvelv/ui/components/badge";
import { Button } from "@hvelv/ui/components/button";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { TableToolbar } from "@hvelv/ui/components/dataTable/toolbar";
import { Eye, EyeOff } from "@hvelv/ui/components/icons";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { AccessTableEmptyState } from "@/components/common/dataTableEmptyStates";
import { DataTableErrorBanner } from "@/components/common/dataTableStatus";
import { ViewerCell } from "@/features/analytics";
import { useAccessTableData } from "@/features/datarooms/shared/access/accessClient.ts";
import {
  ACCESS_PAGE_KEY,
  ACCESS_PER_PAGE_KEY,
  ACCESS_SORT_KEY,
  type AccessMember,
} from "@/features/datarooms/shared/access/accessList.ts";
import { useOrg, useRoleDisplay } from "@/features/organization";
import { toRequestError } from "@/lib/api/clientErrors";
import { orgFetch } from "@/lib/fetcher";

interface AccessTableProps {
  organizationSlug: string;
  dataroomId: string;
  readOnly?: boolean | undefined;
  onMutate?: (() => void) | undefined;
}

export function AccessTable({
  organizationSlug,
  dataroomId,
  readOnly = false,
  onMutate,
}: AccessTableProps) {
  const { organizationId, can } = useOrg();
  const { t } = useLingui();
  const getRoleDisplay = useRoleDisplay();
  const canManage = can("admin");
  const roleOptions = useMemo(
    () => [
      { label: t`Owner`, value: "owner" },
      { label: t`Admin`, value: "admin" },
      { label: t`Member`, value: "member" },
    ],
    [t],
  );

  const { members, pageCount, perPage, isPending, isFetching, error, refetch } =
    useAccessTableData(organizationSlug, dataroomId, true, organizationId);

  const handleToggleAccess = useCallback(
    async (member: AccessMember) => {
      if (member.role === "owner") {
        toast.error(t`Owners always have access and cannot be removed`);
        return;
      }
      if (!canManage) {
        toast.error(t`You don't have permission to change access`);
        return;
      }

      const action = member.excluded ? "restore" : "exclude";
      const res = await orgFetch(`/api/v1/datarooms/${dataroomId}/access`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: member.userId, action }),
      });

      if (!res.ok) {
        const err = await toRequestError(res, t`Failed to update access`);
        toast.error(err.message);
        return;
      }
      toast.success(
        action === "exclude"
          ? t`Access removed - they will no longer see this dataroom`
          : t`Access restored`,
      );
      if (onMutate) onMutate();
      else void refetch();
    },
    [canManage, dataroomId, refetch, onMutate, t],
  );

  const columns = useMemo<ColumnDef<AccessMember>[]>(
    () => [
      {
        id: "user",
        accessorFn: (row) => row.user.name || row.user.email || "",
        size: 300,
        minSize: 200,
        maxSize: 500,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Member`} />
        ),
        cell: ({ row }) => {
          const m = row.original;
          return (
            <ViewerCell
              viewerName={m.user.name}
              viewerEmail={m.user.email}
              image={m.user.image}
            />
          );
        },
        enableColumnFilter: true,
        enableSorting: true,
        meta: {
          label: t`Member`,
          variant: "text" as const,
          placeholder: t`Search by name or email...`,
        },
      },
      {
        id: "role",
        accessorKey: "role",
        size: 120,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Role`} />
        ),
        cell: ({ row }) => (
          <Badge variant="secondary" className="font-normal">
            {getRoleDisplay(row.original.role).label}
          </Badge>
        ),
        enableColumnFilter: true,
        enableSorting: true,
        meta: {
          label: t`Role`,
          variant: "multiSelect" as const,
          align: "center",
          options: roleOptions,
        },
      },
      {
        id: "access",
        accessorKey: "hasAccess",
        size: 140,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Access`} />
        ),
        cell: ({ row }) => {
          const m = row.original;
          const memberIsOwner = m.role === "owner";
          return (
            <span className="text-muted-foreground text-sm">
              {memberIsOwner || m.role === "admin"
                ? t`Always has access`
                : m.hasAccess
                  ? t`Has access`
                  : t`No access`}
            </span>
          );
        },
        enableColumnFilter: true,
        enableSorting: true,
        meta: {
          label: t`Access`,
          variant: "multiSelect" as const,
          align: "center",
          options: [
            { label: t`Has access`, value: "true" },
            { label: t`No access`, value: "false" },
          ],
        },
      },
      {
        id: "actions",
        meta: { align: "right" },
        size: 100,
        minSize: 80,
        maxSize: 120,
        header: () => <span className="sr-only">{t`Actions`}</span>,
        cell: ({ row }) => {
          const m = row.original;
          if (readOnly || m.role === "owner" || !canManage) {
            return null;
          }

          return (
            <Button
              variant={m.excluded ? "ghost" : "ghost-destructive-subtle"}
              size="sm"
              className="text-muted-foreground hover:text-foreground"
              onClick={() => handleToggleAccess(m)}
              icon={
                m.excluded ? (
                  <Eye className="h-4 w-4" />
                ) : (
                  <EyeOff className="h-4 w-4" />
                )
              }
              tooltip={m.excluded ? t`Restore access` : t`Remove access`}
              text={m.excluded ? t`Restore access` : t`Remove access`}
            />
          );
        },
        enableSorting: false,
        enableHiding: false,
      },
    ],
    [canManage, getRoleDisplay, handleToggleAccess, readOnly, roleOptions, t],
  );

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
      page: ACCESS_PAGE_KEY,
      perPage: ACCESS_PER_PAGE_KEY,
      sort: ACCESS_SORT_KEY,
    },
  });

  return (
    <>
      {error ? (
        <DataTableErrorBanner
          error={error}
          hasRows={members.length > 0}
          fallback={t`Dataroom access could not be loaded.`}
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
            <AccessTableEmptyState
              hasActiveFilters={
                table.state.columnFilters.length > 0 ||
                Boolean(table.state.globalFilter)
              }
            />
          )
        }
      >
        <TableToolbar table={table} disabled={isPending} />
        {isPending ? (
          <span role="status" className="sr-only">
            {t`Loading dataroom access…`}
          </span>
        ) : null}
      </DataTable>
    </>
  );
}
