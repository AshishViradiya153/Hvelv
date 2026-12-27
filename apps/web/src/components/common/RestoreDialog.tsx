"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { BulkItemsConfirmDialog } from "./BulkItemsConfirmDialog";
import { ItemsActionDescription } from "./utils/dialogDescriptions";

interface RestoreDialogProps {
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
  };
  onSuccess?: (() => void) | undefined;
  isDataroom?: boolean | undefined;
}

export function RestoreDialog({
  isOpen,
  onClose,
  onConfirm,
  items,
  onSuccess,
  isDataroom = false,
}: RestoreDialogProps) {
  const { t } = useLingui();
  return (
    <BulkItemsConfirmDialog
      isOpen={isOpen}
      onClose={onClose}
      onConfirm={onConfirm}
      items={items}
      title={<Trans>Restore items?</Trans>}
      description={
        <ItemsActionDescription
          items={items}
          variant={{
            kind: "restore",
            scope: isDataroom ? "dataroom" : "org",
          }}
        />
      }
      headerNote={
        isDataroom ? (
          <div className="bg-muted/50 text-foreground mt-4 rounded-lg border p-3 text-sm leading-relaxed">
            <Trans>
              Restores items to their previous place in this dataroom when that
              location still exists.
            </Trans>
          </div>
        ) : undefined
      }
      confirmText={t`Restore`}
      busyText={t`Restoring`}
      defaultError={t`Failed to restore items`}
      onSuccess={onSuccess}
    />
  );
}
