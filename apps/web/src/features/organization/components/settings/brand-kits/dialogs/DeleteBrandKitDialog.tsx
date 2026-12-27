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

interface DeleteBrandKitDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kitName: string;
  isPending: boolean;
  onConfirm: () => void;
}

export function DeleteBrandKitDialog({
  open,
  onOpenChange,
  kitName,
  isPending,
  onConfirm,
}: DeleteBrandKitDialogProps) {
  const { t } = useLingui();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="text-destructive h-5 w-5" />
            <Trans>Delete Brand Kit</Trans>
          </DialogTitle>
        </DialogHeader>
        <DialogSection>
          <DialogDescription className="text-muted-foreground">
            <Trans>
              Delete &ldquo;{kitName}&rdquo;? Links using this kit will use the
              org default kit if one exists. This cannot be undone.
            </Trans>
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
