"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import { AlertTriangle } from "@hvelv/ui/components/icons";

import { DialogConfirmFooter } from "@/components/common/utils/DialogConfirmFooter";

interface BulkDeleteTagsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  count: number;
  isPending: boolean;
  onConfirm: () => void;
}

export function BulkDeleteTagsDialog({
  open,
  onOpenChange,
  count,
  isPending,
  onConfirm,
}: BulkDeleteTagsDialogProps) {
  const { t } = useLingui();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="text-destructive h-5 w-5" />
            <Trans>Delete Tags</Trans>
          </DialogTitle>
        </DialogHeader>
        <DialogSection>
          <DialogDescription className="text-muted-foreground">
            {count > 1 ? (
              <Trans>
                Are you sure you want to delete {count} selected tags? This will
                remove them from every document, folder, data room, link,
                contact, group and preset using them. This action cannot be
                undone.
              </Trans>
            ) : (
              <Trans>
                Are you sure you want to delete 1 selected tag? This will remove
                it from every document, folder, data room, link, contact, group
                and preset using it. This action cannot be undone.
              </Trans>
            )}
          </DialogDescription>
        </DialogSection>
        <DialogConfirmFooter
          onCancel={() => onOpenChange(false)}
          onConfirm={onConfirm}
          isBusy={isPending}
          confirmText={t`Delete`}
          busyText={t`Deleting`}
        />
      </DialogContent>
    </Dialog>
  );
}
