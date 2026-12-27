"use client";

import { useState } from "react";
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
import { Archive, ArchiveRestore } from "@hvelv/ui/components/icons";

interface ArchiveLinkDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<{ success: boolean; error?: string | undefined }>;
  linkName?: string | null | undefined;
  onSuccess?: (() => void) | undefined;
  isArchiving?: boolean | undefined;
}

export function ArchiveLinkDialog({
  isOpen,
  onClose,
  onConfirm,
  linkName,
  onSuccess,
  isArchiving = true,
}: ArchiveLinkDialogProps) {
  const { t } = useLingui();
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleArchive = async () => {
    setIsProcessing(true);
    setError(null);

    try {
      const result = await onConfirm();
      if (result.success) {
        onSuccess?.();
        onClose();
      } else {
        setError(
          result.error ||
            (isArchiving
              ? t`Failed to archive link`
              : t`Failed to unarchive link`),
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t`Unknown error occurred`);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isArchiving ? (
              <Trans>Archive Link</Trans>
            ) : (
              <Trans>Unarchive Link</Trans>
            )}
          </DialogTitle>
        </DialogHeader>
        <DialogSection>
          <DialogDescription className="text-muted-foreground">
            {isArchiving ? (
              linkName ? (
                <Trans>
                  Are you sure you want to archive &quot;{linkName}&quot;?
                  Archived links will be hidden from the main view but can be
                  restored later.
                </Trans>
              ) : (
                <Trans>
                  Are you sure you want to archive this link? Archived links
                  will be hidden from the main view but can be restored later.
                </Trans>
              )
            ) : linkName ? (
              <Trans>
                Are you sure you want to unarchive &quot;{linkName}&quot;? This
                will restore the link to the main view.
              </Trans>
            ) : (
              <Trans>
                Are you sure you want to unarchive this link? This will restore
                the link to the main view.
              </Trans>
            )}
          </DialogDescription>
          {error && (
            <div className="bg-destructive/10 border-destructive/20 mt-4 rounded-lg border p-3">
              <p className="text-destructive text-sm">{error}</p>
            </div>
          )}
        </DialogSection>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={onClose}
            disabled={isProcessing}
            text={t`Cancel`}
          />
          <Button
            variant={isArchiving ? "default" : "default"}
            onClick={handleArchive}
            disabled={isProcessing}
            loading={isProcessing}
            icon={
              isArchiving ? (
                <Archive className="h-4 w-4" />
              ) : (
                <ArchiveRestore className="h-4 w-4" />
              )
            }
            text={
              isProcessing
                ? isArchiving
                  ? t`Archiving`
                  : t`Unarchiving`
                : isArchiving
                  ? t`Archive`
                  : t`Unarchive`
            }
          />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
