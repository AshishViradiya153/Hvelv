"use client";

import { useState, type SubmitEvent } from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import { Plus, UserPlus } from "@hvelv/ui/components/icons";

import { useInviteMember } from "@/features/organization/hooks/members/useInviteMember";

import { InviteRowFields } from "./InviteRowFields";
import {
  applyFailures,
  createInviteRow,
  validateRows,
  type InviteRow,
} from "./inviteRows";

interface AddMemberDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationId: string;
  onSuccess?: (() => void) | undefined;
}

export function AddMemberDialog({
  open,
  onOpenChange,
  organizationId,
  onSuccess,
}: AddMemberDialogProps) {
  const { t } = useLingui();
  const [rows, setRows] = useState<InviteRow[]>(() => [createInviteRow()]);
  const [formError, setFormError] = useState<string | null>(null);
  const { inviteMembers, isPending } = useInviteMember();

  const filledCount = rows.reduce(
    (count, row) => (row.email.trim() ? count + 1 : count),
    0,
  );

  const roleOptions = [
    { value: "member", label: t`Member` },
    { value: "admin", label: t`Admin` },
  ];

  const resetForm = () => {
    setRows([createInviteRow()]);
    setFormError(null);
  };

  const handleAddClick = () => {
    if (isPending) return;
    setRows((prev) => [...prev, createInviteRow()]);
    setFormError(null);
  };

  const removeRow = (id: string) => {
    if (isPending) return;
    setRows((prev) =>
      prev.length <= 1 ? prev : prev.filter((row) => row.id !== id),
    );
    setFormError(null);
  };

  const updateRow = (
    id: string,
    updates: Partial<Pick<InviteRow, "email" | "role">>,
  ) => {
    setRows((prev) =>
      prev.map((row) =>
        row.id === id ? { ...row, ...updates, error: undefined } : row,
      ),
    );
    setFormError(null);
  };

  const handleSubmit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isPending) return;

    if (filledCount === 0) {
      setFormError(t`Enter at least one email address`);
      return;
    }

    const validated = validateRows(rows, {
      invalidEmail: t`Please enter a valid email address`,
      duplicateEmail: t`This email is already in the list`,
    });

    setRows(validated.rows);
    if (!validated.ok) return;

    setFormError(null);
    const { members } = validated;

    inviteMembers({
      members,
      organizationId,
      onSuccess: () => {
        resetForm();
        onOpenChange(false);
        onSuccess?.();
      },
      onPartialError: (failures) => {
        setRows((prev) => applyFailures(prev, failures));
        if (failures.length < members.length) {
          onSuccess?.();
        }
      },
      onError: setFormError,
    });
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen && isPending) return;
    if (!newOpen) resetForm();
    onOpenChange(newOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit} noValidate>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="h-5 w-5" />
              <Trans>Add Member</Trans>
            </DialogTitle>
            <DialogDescription>
              <Trans>
                Invite new members to your organization by email. They will
                receive an invitation email to join.
              </Trans>
            </DialogDescription>
          </DialogHeader>
          <DialogSection className="space-y-3">
            <div className="flex justify-end">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-8 shrink-0"
                onClick={handleAddClick}
                disabled={isPending}
                tooltip={t`Add`}
                icon={<Plus className="h-4 w-4" />}
                aria-label={t`Add`}
              />
            </div>

            <div className="max-h-[50vh] space-y-2 overflow-y-auto rounded-md p-0.5">
              {rows.map((row, index) => (
                <InviteRowFields
                  key={row.id}
                  row={row}
                  index={index}
                  showRemove={rows.length > 1}
                  disabled={isPending}
                  roleOptions={roleOptions}
                  emailPlaceholder={t`colleague@example.com`}
                  rolePlaceholder={t`Role`}
                  removeLabel={t`Remove`}
                  onUpdate={updateRow}
                  onRemove={removeRow}
                />
              ))}
            </div>

            {formError ? (
              <p className="text-destructive text-sm">{formError}</p>
            ) : null}
          </DialogSection>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={isPending}
              text={t`Cancel`}
            />
            <Button
              type="submit"
              disabled={isPending || filledCount === 0}
              loading={isPending}
              text={
                isPending
                  ? t`Sending`
                  : filledCount > 1
                    ? t`Send Invitations`
                    : t`Send Invitation`
              }
            />
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
