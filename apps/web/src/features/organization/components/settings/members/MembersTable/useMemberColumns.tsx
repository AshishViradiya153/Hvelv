"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { createSelectColumn } from "@hvelv/ui/components/dataTable/selectColumn";
import { Crown, KeyRound, LogOut, UserMinus } from "@hvelv/ui/components/icons";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { DropdownSelect } from "@/components/common/forms/DropdownSelect";
import { ViewerCell } from "@/features/analytics";
import type { Member } from "@/features/organization/hooks/members/useMembers";
import { useRoleDisplay } from "@/features/organization/hooks/org/switcher/useRoleDisplay";

interface MemberColumnsProps {
  canEditRole: boolean;
  canRemoveMembers: boolean;
  canManageRecoveryCode: boolean;
  currentUserEmail: string | null | undefined;
  isOwner: boolean;
  isPending: boolean;
  handleUpdateRole: (member: Member, role: "member" | "admin") => void;
  handleRemoveClick: (member: Member) => void;
  handleTransferClick: (member: Member) => void;
  handleRecoveryClick: (member: Member) => void;
}

export function useMemberColumns({
  canEditRole,
  canRemoveMembers,
  canManageRecoveryCode,
  currentUserEmail,
  isOwner,
  isPending,
  handleUpdateRole,
  handleRemoveClick,
  handleTransferClick,
  handleRecoveryClick,
}: MemberColumnsProps) {
  const { t } = useLingui();
  const getRoleDisplay = useRoleDisplay();

  return useMemo<ColumnDef<Member>[]>(
    () => [
      createSelectColumn<Member>({
        labels: { all: t`Select all`, row: t`Select row` },
        canSelect: (member) => member.role !== "owner",
      }),
      {
        id: "user",
        accessorKey: "user.email",
        size: 300,
        minSize: 200,
        maxSize: 500,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Member`} />
        ),
        cell: ({ row }) => {
          const member = row.original;
          return (
            <ViewerCell
              viewerName={member.user.name}
              viewerEmail={member.user.email}
              image={member.user.image}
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
        size: 150,
        minSize: 120,
        maxSize: 200,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Role`} />
        ),
        cell: ({ row }) => {
          const member = row.original;
          const currentRole = member.role;
          const isMemberOwner = currentRole === "owner";
          const isPeerAdmin = currentRole === "admin";
          // An admin may only manage members, never a peer admin.
          const canEdit =
            canEditRole && !isMemberOwner && (isOwner || !isPeerAdmin);
          if (isMemberOwner || !canEdit) {
            return (
              <span className="text-foreground text-sm font-medium">
                {getRoleDisplay(currentRole).label}
              </span>
            );
          }

          return (
            <DropdownSelect
              value={currentRole}
              placeholder={t`Select role`}
              disabled={isPending}
              triggerClassName="w-[120px]"
              options={[
                { value: "member", label: t`Member` },
                { value: "admin", label: t`Admin` },
              ]}
              onValueChange={(value) => {
                if (
                  (value === "member" || value === "admin") &&
                  value !== currentRole
                ) {
                  handleUpdateRole(member, value);
                }
              }}
            />
          );
        },
        enableColumnFilter: true,
        enableSorting: true,
        meta: {
          label: t`Role`,
          variant: "multiSelect" as const,
          align: "center",
          options: [
            { label: t`Owner`, value: "owner" },
            { label: t`Admin`, value: "admin" },
            { label: t`Member`, value: "member" },
          ],
        },
      },
      {
        id: "createdAt",
        accessorKey: "createdAt",
        size: 150,
        minSize: 120,
        maxSize: 200,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Joined`} />
        ),
        cell: ({ row }) => (
          <FormattedDateTime
            date={row.original.createdAt}
            className="text-muted-foreground text-sm"
          />
        ),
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
          const member = row.original;
          const currentRole = member.role;
          const isMemberOwner = currentRole === "owner";
          const isPeerAdmin = currentRole === "admin";
          const canEdit =
            canRemoveMembers && !isMemberOwner && (isOwner || !isPeerAdmin);
          const canTransfer = isOwner && !isMemberOwner;
          const isSelf =
            currentUserEmail != null && member.user.email === currentUserEmail;
          const canRecovery =
            canManageRecoveryCode &&
            !isMemberOwner &&
            !isSelf &&
            (isOwner || !isPeerAdmin);
          // Anyone but the owner may leave; the owner transfers first.
          const canLeave =
            !isMemberOwner &&
            !canEdit &&
            currentUserEmail != null &&
            member.user.email === currentUserEmail;

          if (!canEdit && !canTransfer && !canLeave && !canRecovery) {
            return null;
          }

          return (
            <div className="flex w-full justify-end gap-1">
              {canRecovery && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => handleRecoveryClick(member)}
                  disabled={isPending}
                  tooltip={t`Two-factor recovery code`}
                  icon={<KeyRound className="h-4 w-4" />}
                />
              )}
              {canTransfer && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => handleTransferClick(member)}
                  disabled={isPending}
                  tooltip={t`Transfer ownership`}
                  icon={<Crown className="h-4 w-4" />}
                />
              )}
              {canLeave && (
                <Button
                  variant="ghost-destructive-subtle"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => handleRemoveClick(member)}
                  disabled={isPending}
                  tooltip={t`Leave organization`}
                  icon={<LogOut className="h-4 w-4" />}
                />
              )}
              {canEdit && (
                <Button
                  variant="ghost-destructive-subtle"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => handleRemoveClick(member)}
                  disabled={isPending}
                  tooltip={t`Remove member`}
                  icon={<UserMinus className="h-4 w-4" />}
                />
              )}
            </div>
          );
        },
        enableSorting: false,
        enableHiding: false,
      },
    ],
    [
      canEditRole,
      canRemoveMembers,
      canManageRecoveryCode,
      currentUserEmail,
      getRoleDisplay,
      isPending,
      handleUpdateRole,
      handleRemoveClick,
      handleTransferClick,
      handleRecoveryClick,
      isOwner,
      t,
    ],
  );
}
