"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import { Crown } from "@hvelv/ui/components/icons";

import type { Member } from "@/features/organization/hooks/members/useMembers";

interface TransferOwnershipProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transferTarget: Member | null;
  isPending: boolean;
  onConfirm: () => void;
}

export function TransferOwnershipDialog({
  open,
  onOpenChange,
  transferTarget,
  isPending,
  onConfirm,
}: TransferOwnershipProps) {
  const { t } = useLingui();
  const targetName =
    transferTarget?.user.name || transferTarget?.user.email || "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Crown className="h-5 w-5" />
            <Trans>Transfer ownership</Trans>
          </DialogTitle>
          <DialogDescription className="sr-only">
            <Trans>Confirm ownership transfer</Trans>
          </DialogDescription>
        </DialogHeader>
        <DialogSection>
          <DialogDescription className="text-muted-foreground">
            {t`Transfer organization ownership to ${targetName}? You will become an admin. This is required before you can delete your account while owning this workspace.`}
          </DialogDescription>
        </DialogSection>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
            text={t`Cancel`}
          />
          <Button
            onClick={onConfirm}
            disabled={isPending}
            loading={isPending}
            icon={<Crown className="h-4 w-4" />}
            text={isPending ? t`Transferring` : t`Transfer ownership`}
          />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
