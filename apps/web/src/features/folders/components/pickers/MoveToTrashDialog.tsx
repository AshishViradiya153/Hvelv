"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { BulkItemsConfirmDialog } from "@/components/common/BulkItemsConfirmDialog";
import { ItemsActionDescription } from "@/components/common/utils/dialogDescriptions";

interface MoveToTrashDialogProps {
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

export function MoveToTrashDialog({
  isOpen,
  onClose,
  onConfirm,
  items,
  onSuccess,
  isDataroom = false,
}: MoveToTrashDialogProps) {
  const { t } = useLingui();
  const moveScope = isDataroom ? ("dataroom" as const) : ("org" as const);
  return (
    <BulkItemsConfirmDialog
      isOpen={isOpen}
      onClose={onClose}
      onConfirm={onConfirm}
      items={items}
      title={<Trans>Move to trash?</Trans>}
      description={
        <ItemsActionDescription
          items={items}
          variant={{ kind: "move-to-trash", scope: moveScope }}
        />
      }
      headerNote={
        isDataroom ? (
          <div className="bg-muted/50 mt-4 rounded-lg border p-3 text-sm leading-relaxed">
            <p className="text-foreground">
              <Trans>
                You can restore these from Trash in this dataroom. Moving to
                trash does not remove underlying files from All documents.
              </Trans>
            </p>
          </div>
        ) : undefined
      }
      confirmText={t`Move to trash`}
      busyText={t`Moving`}
      defaultError={t`Failed to move items to trash`}
      onSuccess={onSuccess}
      variant="destructive"
    />
  );
}
