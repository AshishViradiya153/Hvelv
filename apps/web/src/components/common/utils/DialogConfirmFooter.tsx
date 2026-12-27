"use client";

import type { ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";

import { buttonVariants } from "@hvelv/ui/components/buttonVariants";
import { DialogFooter } from "@hvelv/ui/components/dialog";
import { Spinner } from "@hvelv/ui/components/spinner";

interface DialogConfirmFooterProps {
  onCancel: () => void;
  onConfirm: () => void | Promise<unknown>;
  isBusy?: boolean | undefined;
  cancelText?: ReactNode | undefined;
  confirmText: ReactNode;
  busyText?: ReactNode | undefined;
  confirmDisabled?: boolean | undefined;
  hideConfirm?: boolean | undefined;
  variant?: "destructive" | "default" | undefined;
}

export function DialogConfirmFooter({
  onCancel,
  onConfirm,
  isBusy = false,
  cancelText,
  confirmText,
  busyText,
  confirmDisabled,
  hideConfirm = false,
  variant = "destructive",
}: DialogConfirmFooterProps) {
  const { t } = useLingui();

  return (
    <DialogFooter>
      <button
        type="button"
        className={buttonVariants({ variant: "outline", size: "sm" })}
        onClick={onCancel}
        disabled={isBusy}
      >
        {cancelText ?? t`Cancel`}
      </button>
      {hideConfirm ? null : (
        <button
          type="button"
          className={buttonVariants({
            variant: variant === "default" ? "default" : "destructive",
            size: "sm",
          })}
          onClick={() => void onConfirm()}
          disabled={confirmDisabled ?? isBusy}
          aria-busy={isBusy || undefined}
        >
          {isBusy ? <Spinner /> : null}
          {isBusy && busyText !== undefined ? busyText : confirmText}
        </button>
      )}
    </DialogFooter>
  );
}
