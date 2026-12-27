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

interface DeletePresetsProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  count: number;
  isPending: boolean;
  onConfirm: () => void;
}

export function DeletePresetsDialog({
  open,
  onOpenChange,
  count,
  isPending,
  onConfirm,
}: DeletePresetsProps) {
  const { t } = useLingui();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="text-destructive h-5 w-5" />
            <Trans>Delete Link Presets</Trans>
          </DialogTitle>
        </DialogHeader>
        <DialogSection>
          <DialogDescription className="text-muted-foreground">
            {count > 1 ? (
              <Trans>
                Are you sure you want to delete {count} selected link presets?
                This action cannot be undone.
              </Trans>
            ) : (
              <Trans>
                Are you sure you want to delete 1 selected link preset? This
                action cannot be undone.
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
