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

interface DeleteLinkPresetDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  presetName: string;
  isPending: boolean;
  onConfirm: () => void;
}

export function DeleteLinkPresetDialog({
  open,
  onOpenChange,
  presetName,
  isPending,
  onConfirm,
}: DeleteLinkPresetDialogProps) {
  const { t } = useLingui();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="text-destructive h-5 w-5" />
            <Trans>Delete Link Preset</Trans>
          </DialogTitle>
        </DialogHeader>
        <DialogSection>
          <DialogDescription className="text-muted-foreground">
            <Trans>
              Are you sure you want to delete &ldquo;{presetName}&rdquo;? This
              action cannot be undone.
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
