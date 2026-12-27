"use client";

import type { ReactNode } from "react";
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
import { Spinner } from "@hvelv/ui/components/spinner";

export interface ConfirmAlertDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description: ReactNode;
  onConfirm: () => void;
  cancelLabel?: ReactNode | undefined;
  confirmLabel?: ReactNode | undefined;
  confirmLoading?: boolean | undefined;
  confirmDisabled?: boolean | undefined;
  destructive?: boolean | undefined;
  descriptionAsChild?: boolean | undefined;
}

export function ConfirmAlertDialog({
  open,
  onOpenChange,
  title,
  description,
  onConfirm,
  cancelLabel,
  confirmLabel,
  confirmLoading = false,
  confirmDisabled = false,
  destructive = false,
  descriptionAsChild = false,
}: ConfirmAlertDialogProps) {
  const { t } = useLingui();

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription asChild={descriptionAsChild}>
            {description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={confirmLoading}>
            {cancelLabel ?? <Trans>Cancel</Trans>}
          </AlertDialogCancel>
          <AlertDialogAction
            variant={destructive ? "destructive" : undefined}
            disabled={confirmLoading || confirmDisabled}
            aria-busy={confirmLoading || undefined}
            onClick={(event) => {
              event.preventDefault();
              onConfirm();
            }}
          >
            {confirmLoading ? <Spinner /> : null}
            {confirmLabel ?? (destructive ? t`Delete` : t`Confirm`)}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
