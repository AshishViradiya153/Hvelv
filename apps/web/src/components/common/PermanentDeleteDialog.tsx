"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { BulkItemsConfirmDialog } from "./BulkItemsConfirmDialog";
import { ItemsActionDescription } from "./utils/dialogDescriptions";

interface PermanentDeleteDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<{ success: boolean; error?: string | undefined }>;
  items: {
    folders?:
      | Array<{
          id: string;
          name: string;
          documentsCount?: number | undefined;
          foldersCount?: number | undefined;
        }>
      | undefined;
    documents?: Array<{ id: string; name: string }> | undefined;
    sections?: Array<{ id: string; name: string }> | undefined;
    exports?: Array<{ id: string; name: string }> | undefined;
  };
  onSuccess?: (() => void) | undefined;
  isDataroom?: boolean | undefined;
}

export function PermanentDeleteDialog({
  isOpen,
  onClose,
  onConfirm,
  items,
  onSuccess,
  isDataroom = false,
}: PermanentDeleteDialogProps) {
  const { t } = useLingui();
  return (
    <BulkItemsConfirmDialog
      isOpen={isOpen}
      onClose={onClose}
      onConfirm={onConfirm}
      items={items}
      title={<Trans>Delete permanently?</Trans>}
      description={
        <ItemsActionDescription
          items={items}
          variant={{
            kind: "permanent-delete",
            scope: isDataroom ? "dataroom" : "org",
          }}
        />
      }
      confirmText={t`Delete permanently`}
      busyText={t`Deleting`}
      defaultError={t`Failed to permanently delete items`}
      onSuccess={onSuccess}
      variant="destructive"
    />
  );
}
