"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import type { ContentDialogItems } from "@/features/content/shared/dialogs/types";

import { BulkItemsConfirmDialog } from "./BulkItemsConfirmDialog";

interface BulkMoveSpaceDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<{ success: boolean; error?: string | undefined }>;
  items: ContentDialogItems;
  toSpace: "library" | "personal";
  onSuccess?: (() => void) | undefined;
}

export function BulkMoveSpaceDialog({
  isOpen,
  onClose,
  onConfirm,
  items,
  toSpace,
  onSuccess,
}: BulkMoveSpaceDialogProps) {
  const { t } = useLingui();
  const toPersonal = toSpace === "personal";

  return (
    <BulkItemsConfirmDialog
      isOpen={isOpen}
      onClose={onClose}
      onConfirm={onConfirm}
      items={items}
      onSuccess={onSuccess}
      title={
        toPersonal ? (
          <Trans>Move to Personal Documents?</Trans>
        ) : (
          <Trans>Move to All Documents?</Trans>
        )
      }
      description={
        toPersonal ? (
          <Trans>
            These items will move to the top level of Personal Documents and
            leave their current folder in All Documents. Only you can see them
            there. Documents that belong to a dataroom cannot move to Personal —
            remove them from the dataroom first.
          </Trans>
        ) : (
          <Trans>
            These items will move to the top level of All Documents and leave
            their current folder in Personal Documents, making them available to
            your organization.
          </Trans>
        )
      }
      confirmText={toPersonal ? t`Move to Personal` : t`Move to Library`}
      busyText={t`Moving`}
      defaultError={
        toPersonal
          ? t`Failed to move items to Personal Documents`
          : t`Failed to move items to All Documents`
      }
    />
  );
}
