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

import { DialogConfirmFooter } from "@/components/common/utils/DialogConfirmFooter";

interface BulkInvitationDialogProps {
  action: "cancel" | "decline";
  open: boolean;
  onOpenChange: (open: boolean) => void;
  count: number;
  isPending: boolean;
  onConfirm: () => void;
}

export function BulkInvitationDialog({
  action,
  open,
  onOpenChange,
  count,
  isPending,
  onConfirm,
}: BulkInvitationDialogProps) {
  const { t } = useLingui();
  const isCancel = action === "cancel";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isCancel ? (
              <Trans>Cancel Invitations</Trans>
            ) : (
              <Trans>Decline Invitations</Trans>
            )}
          </DialogTitle>
          <DialogDescription>
            {isCancel ? (
              count > 1 ? (
                <Trans>
                  Are you sure you want to cancel {count} invitations? This
                  action cannot be undone.
                </Trans>
              ) : (
                <Trans>
                  Are you sure you want to cancel 1 invitation? This action
                  cannot be undone.
                </Trans>
              )
            ) : count > 1 ? (
              <Trans>
                Are you sure you want to decline {count} invitations? This
                action cannot be undone.
              </Trans>
            ) : (
              <Trans>
                Are you sure you want to decline 1 invitation? This action
                cannot be undone.
              </Trans>
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogSection>
          <div className="bg-muted rounded-lg p-4">
            <div className="text-muted-foreground text-sm">
              {isCancel ? (
                count > 1 ? (
                  <Trans>This will cancel {count} pending invitations.</Trans>
                ) : (
                  <Trans>This will cancel 1 pending invitation.</Trans>
                )
              ) : count > 1 ? (
                <Trans>This will decline {count} incoming invitations.</Trans>
              ) : (
                <Trans>This will decline 1 incoming invitation.</Trans>
              )}
            </div>
          </div>
        </DialogSection>
        <DialogConfirmFooter
          onCancel={() => onOpenChange(false)}
          onConfirm={onConfirm}
          isBusy={isPending}
          confirmText={
            isCancel ? t`Cancel Invitations` : t`Decline Invitations`
          }
          busyText={isCancel ? t`Cancelling` : t`Declining`}
        />
      </DialogContent>
    </Dialog>
  );
}
