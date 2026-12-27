"use client";

import { Trans } from "@lingui/react/macro";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@hvelv/ui/components/dialog";

import { useCreateOrg } from "@/features/organization/hooks/org/switcher/useCreateOrg";

import { CreateOrgFormBody } from "./CreateOrgFormBody";

interface CreateOrgDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

export function CreateOrgDialog({ isOpen, onClose }: CreateOrgDialogProps) {
  const { create } = useCreateOrg();

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="text-xl font-semibold">
            <Trans>Create Organization</Trans>
          </DialogTitle>
          <DialogDescription className="sr-only">
            <Trans>
              Set up your new organization with a name, URL, industry type, and
              storage region.
            </Trans>
          </DialogDescription>
        </DialogHeader>

        {isOpen ? (
          <CreateOrgFormBody create={create} onClose={onClose} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
