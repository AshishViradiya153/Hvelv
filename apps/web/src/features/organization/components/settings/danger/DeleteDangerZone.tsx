"use client";

import { useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { DeleteDialog } from "@/components/common/DeleteDialog";
import { useDeleteCheck } from "@/hooks/deletion/useDeleteCheck";
import type { DeleteTarget } from "@/lib/deletion/types";

import { DangerZoneShell } from "./DangerZoneShell";

interface DeleteDangerZoneProps {
  target: DeleteTarget;
  organizationId?: string | undefined;
  title?: string | undefined;
  description: string;
  actionLabel: string;
  confirmText?: string | undefined;
  isLoading?: boolean | undefined;
  onAction: () => Promise<{
    success: boolean;
    error?: string | undefined;
  }>;
}

export function DeleteDangerZone({
  target,
  organizationId,
  title,
  description,
  actionLabel,
  confirmText,
  isLoading = false,
  onAction,
}: DeleteDangerZoneProps) {
  const { t } = useLingui();
  const zoneTitle = title ?? t`Danger Zone`;
  const confirmWord =
    target === "account"
      ? t`confirm delete account`
      : t`confirm delete organization`;
  const deletingLabel =
    target === "account" ? t`Deleting account` : t`Deleting organization`;

  const checkInput =
    target === "account"
      ? { target: "account" as const }
      : organizationId
        ? { target: "organization" as const, organizationId }
        : null;

  const {
    data: check,
    isLoading: deleteCheckIsLoading,
    error: checkError,
  } = useDeleteCheck(checkInput);
  const [open, setOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const confirmDelete = async () => {
    setIsDeleting(true);
    try {
      const result = await onAction();
      if (result.success) {
        setOpen(false);
      }
      return result;
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : t`An unexpected error occurred`;
      return { success: false, error: message };
    } finally {
      setIsDeleting(false);
    }
  };

  if (isLoading || deleteCheckIsLoading) {
    return (
      <DangerZoneShell
        title={zoneTitle}
        actionLabel={actionLabel}
        description={description}
        onOpen={() => {}}
        disabled
        aria-busy
      />
    );
  }

  if (checkError) {
    return (
      <DangerZoneShell
        title={zoneTitle}
        actionLabel={actionLabel}
        description={
          <p className="text-destructive text-xs">
            {t`Could not load deletion details. Please refresh and try again.`}
          </p>
        }
        onOpen={() => {}}
        disabled
      />
    );
  }

  const canDelete = check?.canDelete ?? false;
  const blocked = !canDelete
    ? (check?.gates[0]?.message ??
      t`Complete the required steps before deleting.`)
    : undefined;

  return (
    <>
      <DangerZoneShell
        title={zoneTitle}
        actionLabel={actionLabel}
        description={<p>{description}</p>}
        blocked={blocked}
        onOpen={() => setOpen(true)}
        openLabel={canDelete ? actionLabel : t`Review requirements`}
        disabled={isDeleting}
      />

      <DeleteDialog
        isOpen={open}
        onClose={() => setOpen(false)}
        onConfirm={confirmDelete}
        title={actionLabel}
        description={description}
        confirmText={confirmText}
        confirmWord={confirmWord}
        confirmLabel={actionLabel}
        deletingLabel={deletingLabel}
        gates={check?.gates}
        canDelete={canDelete}
      />
    </>
  );
}
