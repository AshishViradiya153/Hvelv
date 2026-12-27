"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import type { ContentDialogItems } from "@/features/content/shared/dialogs/types";

import { BulkItemsConfirmDialog } from "./BulkItemsConfirmDialog";

interface BulkLibraryVisibleDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<{ success: boolean; error?: string | undefined }>;
  items: ContentDialogItems;
  libraryVisible: boolean;
  onSuccess?: (() => void) | undefined;
}

export function BulkLibraryVisibleDialog({
  isOpen,
  onClose,
  onConfirm,
  items,
  libraryVisible,
  onSuccess,
}: BulkLibraryVisibleDialogProps) {
  const { t } = useLingui();

  return (
    <BulkItemsConfirmDialog
      isOpen={isOpen}
      onClose={onClose}
      onConfirm={onConfirm}
      items={items}
      onSuccess={onSuccess}
      title={
        libraryVisible ? (
          <Trans>Show in All Documents?</Trans>
        ) : (
          <Trans>Hide from All Documents?</Trans>
        )
      }
      description={
        libraryVisible ? (
          <Trans>
            These documents will appear in the All Documents list again. Their
            dataroom placement is unchanged.
          </Trans>
        ) : (
          <Trans>
            These documents will no longer appear in the All Documents list.
            They stay available inside their dataroom(s).
          </Trans>
        )
      }
      confirmText={libraryVisible ? t`Show` : t`Hide`}
      busyText={libraryVisible ? t`Showing` : t`Hiding`}
      defaultError={
        libraryVisible
          ? t`Failed to show documents in All Documents`
          : t`Failed to hide documents from All Documents`
      }
    />
  );
}
