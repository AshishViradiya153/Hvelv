"use client";

import { useMemo } from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { Badge } from "@hvelv/ui/components/badge";
import { Button } from "@hvelv/ui/components/button";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { createSelectColumn } from "@hvelv/ui/components/dataTable/selectColumn";
import { Check, Mail, Trash2, XCircle } from "@hvelv/ui/components/icons";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { DropdownSelect } from "@/components/common/forms/DropdownSelect";
import { ViewerCell } from "@/features/analytics";
import { useRoleDisplay } from "@/features/organization/hooks/org/switcher/useRoleDisplay";
import type { Invitation } from "@/features/sharing";

interface InvitationColumnsOptions {
  isIncoming: boolean;
  canManageMembers: boolean;
  canManageRoles: boolean;
  isRolePending: boolean;
  isCancelPending: boolean;
  isAcceptPending: boolean;
  isDeclinePending: boolean;
  handleUpdateRole: (invitation: Invitation, role: "member" | "admin") => void;
  handleCancelClick: (invitation: Invitation) => void;
  handleAccept: (invitation: Invitation) => void;
  handleDeclineClick: (invitation: Invitation) => void;
}

export function useInvitationColumns({
  isIncoming,
  canManageMembers,
  canManageRoles,
  isRolePending,
  isCancelPending,
  isAcceptPending,
  isDeclinePending,
  handleUpdateRole,
  handleCancelClick,
  handleAccept,
  handleDeclineClick,
}: InvitationColumnsOptions) {
  const { t } = useLingui();
  const getRoleDisplay = useRoleDisplay();

  return useMemo<ColumnDef<Invitation>[]>(
    () => [
      createSelectColumn<Invitation>({
        labels: { all: t`Select all`, row: t`Select row` },
      }),
      {
        id: "email",
        accessorKey: "email",
        size: 400,
        minSize: 300,
        maxSize: 9999,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Email`} />
        ),
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <Mail className="text-muted-foreground h-4 w-4" />
            <span className="text-foreground">{row.original.email}</span>
          </div>
        ),
        enableColumnFilter: true,
        enableSorting: true,
        meta: {
          label: t`Email`,
          variant: "text" as const,
          placeholder: t`Filter by email...`,
        },
      },
      {
        id: "role",
        accessorKey: "role",
        size: 150,
        minSize: 120,
        maxSize: 200,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Role`} />
        ),
        cell: ({ row }) => {
          const invitation = row.original;
          const currentRole = invitation.role === "admin" ? "admin" : "member";

          if (!isIncoming && canManageRoles) {
            return (
              <DropdownSelect
                value={currentRole}
                placeholder={t`Select role`}
                disabled={isRolePending}
                triggerClassName="w-[120px]"
                options={[
                  { value: "member", label: t`Member` },
                  { value: "admin", label: t`Admin` },
                ]}
                onValueChange={(value) => {
                  if (value === "member" || value === "admin") {
                    handleUpdateRole(invitation, value);
                  }
                }}
              />
            );
          }

          const roleDisplay = getRoleDisplay(currentRole);
          return (
            <Badge variant={roleDisplay.variant}>{roleDisplay.label}</Badge>
          );
        },
        enableColumnFilter: true,
        enableSorting: true,
        meta: {
          label: t`Role`,
          variant: "select" as const,
          align: "center",
          options: [
            { label: t`Admin`, value: "admin" },
            { label: t`Member`, value: "member" },
          ],
        },
      },
      {
        id: "invitedBy",
        accessorKey: "inviter.user.name",
        size: 200,
        minSize: 150,
        maxSize: 300,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Invited By`} />
        ),
        cell: ({ row }) => {
          const inviter = row.original.inviter;
          return (
            <ViewerCell
              viewerName={inviter.user.name}
              viewerEmail={inviter.user.email}
              align="left"
            />
          );
        },
        enableSorting: false,
      },
      {
        id: "expiresAt",
        accessorKey: "expiresAt",
        size: 180,
        minSize: 150,
        maxSize: 250,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Expires`} />
        ),
        cell: ({ row }) => {
          const expiresAt = row.original.expiresAt;
          const isExpired = expiresAt < new Date();
          return (
            <div className="flex flex-col">
              <FormattedDateTime
                date={expiresAt}
                relative={false}
                formatOptions={{
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                }}
                className={
                  isExpired
                    ? "text-destructive text-sm"
                    : "text-muted-foreground text-sm"
                }
              />
              {isExpired && (
                <span className="text-destructive text-xs">
                  <Trans>Expired</Trans>
                </span>
              )}
            </div>
          );
        },
        enableSorting: true,
      },
      {
        id: "actions",
        meta: { align: "right" },
        size: 60,
        minSize: 60,
        maxSize: 60,
        header: () => <span className="sr-only">{t`Actions`}</span>,
        cell: ({ row }) => {
          const invitation = row.original;

          if (isIncoming) {
            const isExpired = invitation.expiresAt < new Date();
            return (
              <div className="flex w-full justify-end gap-2">
                <Button
                  variant="outline"
                  className="h-8"
                  onClick={() => handleDeclineClick(invitation)}
                  disabled={isDeclinePending || isExpired}
                  icon={<XCircle className="h-4 w-4" />}
                  text={t`Decline`}
                />
                <Button
                  variant="default"
                  className="h-8"
                  onClick={() => handleAccept(invitation)}
                  disabled={isAcceptPending || isExpired}
                  loading={isAcceptPending}
                  icon={<Check className="h-4 w-4" />}
                  text={t`Accept`}
                />
              </div>
            );
          }

          if (!canManageMembers) {
            return null;
          }

          return (
            <div className="flex w-full justify-end">
              <Button
                variant="ghost-destructive-subtle"
                size="icon"
                onClick={() => handleCancelClick(invitation)}
                disabled={isCancelPending}
                icon={<Trash2 className="h-4 w-4" />}
                tooltip={t`Cancel invitation`}
                aria-label={t`Cancel invitation`}
              />
            </div>
          );
        },
        enableSorting: false,
        enableHiding: false,
      },
    ],
    [
      canManageMembers,
      canManageRoles,
      getRoleDisplay,
      handleUpdateRole,
      isRolePending,
      isCancelPending,
      isAcceptPending,
      isDeclinePending,
      handleCancelClick,
      isIncoming,
      handleAccept,
      handleDeclineClick,
      t,
    ],
  );
}
