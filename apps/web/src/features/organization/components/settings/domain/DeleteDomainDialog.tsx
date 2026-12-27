"use client";

import { useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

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
import type { Domain } from "@/features/organization/hooks/org/switcher/useDomains";
import { readRestErrorBody } from "@/lib/api/clientErrors";
import { orgFetch } from "@/lib/fetcher";
import { DOMAIN } from "@/lib/i18n/globalTerms";

interface DeleteDomainDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  domain: Domain;
  onSuccess?: (() => void) | undefined;
}

export function DeleteDomainDialog({
  open,
  onOpenChange,
  domain,
  onSuccess,
}: DeleteDomainDialogProps) {
  const { t } = useLingui();
  const [isDeleting, setIsDeleting] = useState(false);
  const linkCount = domain._count?.links ?? 0;
  const domainSlug = domain.slug;

  const handleDelete = async () => {
    setIsDeleting(true);

    const promise = orgFetch(`/api/v1/domains/${domain.slug}`, {
      method: "DELETE",
    }).then(async (response) => {
      if (!response.ok) {
        const body: unknown = await response.json().catch(() => null);
        throw new Error(
          readRestErrorBody(
            body,
            response.status,
            t`Failed to delete ${DOMAIN}`,
          ).message,
        );
      }
      onSuccess?.();
    });

    toast.promise(promise, {
      loading: t`Deleting ${DOMAIN}...`,
      success: t`${DOMAIN} deleted successfully`,
      error: (error: Error) => error.message || t`Failed to delete ${DOMAIN}`,
    });

    void promise.finally(() => {
      setIsDeleting(false);
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="text-destructive h-5 w-5" />
            <Trans>Delete {DOMAIN}</Trans>
          </DialogTitle>
        </DialogHeader>
        <DialogSection>
          <DialogDescription className="text-muted-foreground">
            {linkCount > 0 ? (
              linkCount > 1 ? (
                <Trans>
                  Deleting <strong>{domainSlug}</strong> will also permanently
                  delete its <strong>{linkCount}</strong> links. This action
                  cannot be undone.
                </Trans>
              ) : (
                <Trans>
                  Deleting <strong>{domainSlug}</strong> will also permanently
                  delete its <strong>{linkCount}</strong> link. This action
                  cannot be undone.
                </Trans>
              )
            ) : (
              <Trans>
                Are you sure you want to delete <strong>{domainSlug}</strong>?
                This action cannot be undone.
              </Trans>
            )}
          </DialogDescription>
        </DialogSection>
        <DialogConfirmFooter
          onCancel={() => onOpenChange(false)}
          onConfirm={handleDelete}
          isBusy={isDeleting}
          confirmDisabled={isDeleting}
          confirmText={
            linkCount > 0 ? t`Delete ${DOMAIN} and links` : t`Delete`
          }
        />
      </DialogContent>
    </Dialog>
  );
}
