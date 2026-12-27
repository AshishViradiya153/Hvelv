"use client";

import { useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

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

interface ArchiveGroupDialogProps {
  isOpen: boolean;
  onClose: () => void;
  isArchived: boolean;
  description: string;
  onConfirm: () => Promise<{ success: boolean; error?: string | undefined }>;
}

export function ArchiveGroupDialog({
  isOpen,
  onClose,
  isArchived,
  description,
  onConfirm,
}: ArchiveGroupDialogProps) {
  const { t } = useLingui();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [prevOpen, setPrevOpen] = useState(isOpen);
  if (prevOpen !== isOpen) {
    setPrevOpen(isOpen);
    if (!isOpen) {
      setError(null);
      setIsSubmitting(false);
    }
  }

  const handleSubmit = async () => {
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await onConfirm();
      if (!result.success) {
        setError(result.error || t`Failed to update group`);
        return;
      }
      toast.success(
        isArchived
          ? t`Group unarchived successfully`
          : t`Group archived successfully`,
      );
      onClose();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : t`Failed to update group`,
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isSubmitting) onClose();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isArchived ? t`Unarchive group` : t`Archive group`}
          </DialogTitle>
        </DialogHeader>
        <DialogSection>
          <DialogDescription className="text-muted-foreground">
            {description}
          </DialogDescription>
          {error ? (
            <p className="text-destructive mt-4 text-sm">{error}</p>
          ) : null}
        </DialogSection>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isSubmitting}
            text={t`Cancel`}
          />
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting}
            loading={isSubmitting}
            icon={
              isArchived ? (
                <ArchiveRestore className="h-4 w-4" />
              ) : (
                <Archive className="h-4 w-4" />
              )
            }
            text={
              isSubmitting
                ? isArchived
                  ? t`Unarchiving...`
                  : t`Archiving...`
                : isArchived
                  ? t`Unarchive`
                  : t`Archive`
            }
          />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
