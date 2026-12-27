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
import type { Invitation } from "@/features/sharing";

interface DeclineInviteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invitation: Invitation | null;
  isPending: boolean;
  getRoleLabel: (role: string) => string;
  onConfirm: () => void;
}

export function DeclineInvitationDialog({
  open,
  onOpenChange,
  invitation,
  isPending,
  getRoleLabel,
  onConfirm,
}: DeclineInviteProps) {
  const { t } = useLingui();
  const organizationName = invitation?.organization?.name ?? "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            <Trans>Decline Invitation</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>
              Are you sure you want to decline the invitation from{" "}
              <strong>{organizationName}</strong>? This action cannot be undone.
            </Trans>
          </DialogDescription>
        </DialogHeader>
        <DialogSection>
          <div className="bg-muted rounded-lg p-4">
            <div className="text-muted-foreground text-sm">
              <div className="mb-2">
                <span className="font-medium">
                  <Trans>Organization:</Trans>
                </span>{" "}
                {invitation?.organization?.name}
              </div>
              <div className="mb-2">
                <span className="font-medium">
                  <Trans>Your Role:</Trans>
                </span>{" "}
                {invitation && getRoleLabel(invitation.role)}
              </div>
              <div>
                <span className="font-medium">
                  <Trans>Invited by:</Trans>
                </span>{" "}
                {invitation?.inviter.user.name ||
                  invitation?.inviter.user.email}
              </div>
            </div>
          </div>
        </DialogSection>
        <DialogConfirmFooter
          onCancel={() => onOpenChange(false)}
          onConfirm={onConfirm}
          isBusy={isPending}
          confirmText={t`Decline Invitation`}
          busyText={t`Declining`}
        />
      </DialogContent>
    </Dialog>
  );
}
