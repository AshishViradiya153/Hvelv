/* @license Enterprise */

"use client";

import { useState, type ReactNode } from "react";
import { Trans } from "@lingui/react/macro";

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
import { Checkbox } from "@hvelv/ui/components/checkbox";
import { Label } from "@hvelv/ui/components/label";
import { Spinner } from "@hvelv/ui/components/spinner";

interface StorageConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description: ReactNode;
  confirmLabel: ReactNode;
  onConfirm: () => void;
  destructive?: boolean | undefined;
  isPending?: boolean | undefined;
  acknowledgeLabel?: string | undefined;
}

export function StorageConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onConfirm,
  destructive = false,
  isPending = false,
  acknowledgeLabel,
}: StorageConfirmDialogProps) {
  const [acknowledged, setAcknowledged] = useState(false);

  const setOpen = (next: boolean) => {
    if (!next) setAcknowledged(false);
    onOpenChange(next);
  };

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {acknowledgeLabel ? (
          <div className="flex items-start gap-2 py-1">
            <Checkbox
              id="storage-confirm-ack"
              checked={acknowledged}
              onCheckedChange={(checked) => setAcknowledged(checked === true)}
            />
            <Label
              htmlFor="storage-confirm-ack"
              className="text-muted-foreground cursor-pointer text-xs leading-relaxed font-normal"
            >
              {acknowledgeLabel}
            </Label>
          </div>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>
            <Trans>Cancel</Trans>
          </AlertDialogCancel>
          <AlertDialogAction
            variant={destructive ? "destructive" : undefined}
            disabled={isPending || (Boolean(acknowledgeLabel) && !acknowledged)}
            aria-busy={isPending || undefined}
            onClick={onConfirm}
          >
            {isPending ? (
              <span className="inline-flex items-center gap-2">
                <Spinner />
                {confirmLabel}
              </span>
            ) : (
              confirmLabel
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
