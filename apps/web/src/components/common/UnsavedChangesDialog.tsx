"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@hvelv/ui/components/alertDialog";

interface UnsavedChangesDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onDiscard: () => void;
  onCancel: () => void;
  description?: string | undefined;
}

export function UnsavedChangesDialog({
  isOpen,
  onOpenChange,
  onDiscard,
  onCancel,
  description,
}: UnsavedChangesDialogProps) {
  const { t } = useLingui();

  return (
    <AlertDialog open={isOpen} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            <Trans>Discard changes?</Trans>
          </AlertDialogTitle>
          <AlertDialogDescription>
            {description ||
              t`You have unsaved changes in this form. Are you sure you want to discard them and close?`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onCancel}>
            <Trans>Cancel</Trans>
          </AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onDiscard}>
            <Trans>Discard changes</Trans>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
