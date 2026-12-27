"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@hvelv/ui/components/dialog";

import { DialogConfirmFooter } from "@/components/common/utils/DialogConfirmFooter";
import type { Invitation } from "@/features/sharing";

interface CancelInvitationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invitation: Invitation | null;
  isPending: boolean;
  onConfirm: () => void;
}

export function CancelInvitationDialog({
  open,
  onOpenChange,
  invitation,
  isPending,
  onConfirm,
}: CancelInvitationDialogProps) {
  const { t } = useLingui();
  const invitationEmail = invitation?.email ?? "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            <Trans>Cancel Invitation</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>
              Are you sure you want to cancel the invitation sent to{" "}
              <strong>{invitationEmail}</strong>? This action cannot be undone.
            </Trans>
          </DialogDescription>
        </DialogHeader>
        <DialogConfirmFooter
          onCancel={() => onOpenChange(false)}
          onConfirm={onConfirm}
          isBusy={isPending}
          confirmText={t`Cancel Invitation`}
          busyText={t`Cancelling`}
        />
      </DialogContent>
    </Dialog>
  );
}
