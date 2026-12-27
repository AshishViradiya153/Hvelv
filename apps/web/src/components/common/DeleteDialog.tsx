"use client";

import { useState } from "react";
import Link from "next/link";
import { useLingui } from "@lingui/react/macro";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import { Input } from "@hvelv/ui/components/input";

import type { DeleteGate } from "@/lib/deletion/types";

import { DialogConfirmFooter } from "./utils/DialogConfirmFooter";
import { DialogErrorBox } from "./utils/DialogErrorBox";
import { useAsyncConfirm } from "./utils/useAsyncConfirm";

export interface DeleteDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<{
    success: boolean;
    error?: string | undefined;
  }>;
  title: string;
  description: string;
  confirmText?: string | undefined;
  confirmWord: string;
  confirmLabel: string;
  deletingLabel?: string | undefined;
  gates?: DeleteGate[] | undefined;
  canDelete?: boolean | undefined;
}

export function DeleteDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmText,
  confirmWord,
  confirmLabel,
  deletingLabel,
  gates = [],
  canDelete = true,
}: DeleteDialogProps) {
  const { t } = useLingui();
  const [typed, setTyped] = useState("");
  const {
    runConfirm,
    isBusy: isDeleting,
    error,
    reset,
    busyRef,
  } = useAsyncConfirm({
    onConfirm,
    onClose: () => {
      setTyped("");
      onClose();
    },
    defaultError: t`Failed to complete action`,
  });

  const handleClose = () => {
    if (busyRef.current) return;
    setTyped("");
    reset();
    onClose();
  };

  const handleConfirm = async () => {
    if (!canDelete) {
      handleClose();
      return;
    }

    if (typed.toLowerCase() !== confirmWord.toLowerCase()) {
      return;
    }
    await runConfirm();
  };

  const canConfirm =
    canDelete &&
    typed.toLowerCase() === confirmWord.toLowerCase() &&
    !isDeleting;

  const intro = canDelete ? (confirmText ?? description) : undefined;

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) handleClose();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {canDelete ? null : (
            <DialogDescription>
              {t`Review deletion requirements`}
            </DialogDescription>
          )}
        </DialogHeader>

        <DialogSection>
          {intro ? (
            <DialogDescription className="text-muted-foreground">
              {intro}
            </DialogDescription>
          ) : null}

          {!canDelete && gates.length > 0 ? (
            <div className="bg-destructive/10 border-destructive/20 space-y-2 rounded-lg border p-3">
              {gates.map((gate) => (
                <div key={gate.code}>
                  <p className="text-destructive text-sm">{gate.message}</p>
                  {gate.links && gate.links.length > 0 ? (
                    <ul className="mt-2 space-y-1">
                      {gate.links.map((link, index) => (
                        <li key={`${gate.code}-${link.href}-${index}`}>
                          <Link
                            href={link.href}
                            className="text-foreground text-sm underline"
                            onClick={handleClose}
                          >
                            {link.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}

          {canDelete ? (
            <div className="mt-4 flex flex-col gap-2">
              <label
                htmlFor="delete-confirm-input"
                className="text-muted-foreground text-sm"
              >
                {t`Type`}{" "}
                <span className="text-foreground font-mono font-semibold">
                  {confirmWord}
                </span>{" "}
                {t`to confirm:`}
              </label>
              <Input
                id="delete-confirm-input"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder={confirmWord}
                disabled={isDeleting}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === "Enter" && canConfirm) {
                    void handleConfirm();
                  }
                }}
              />
            </div>
          ) : null}

          <DialogErrorBox error={error} />
        </DialogSection>

        <DialogConfirmFooter
          onCancel={handleClose}
          onConfirm={handleConfirm}
          isBusy={isDeleting}
          cancelText={canDelete ? t`Cancel` : t`Close`}
          confirmDisabled={!canConfirm}
          hideConfirm={!canDelete}
          confirmText={confirmLabel}
          busyText={deletingLabel ?? t`Deleting`}
        />
      </DialogContent>
    </Dialog>
  );
}
