"use client";

import type { ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";

import type { ContentDialogItems } from "@/features/content/shared/dialogs/types";

import { DialogConfirmFooter } from "./utils/DialogConfirmFooter";
import { DialogErrorBox } from "./utils/DialogErrorBox";
import { DialogItemsPreview } from "./utils/DialogItemsPreview";
import { useAsyncConfirm } from "./utils/useAsyncConfirm";

interface BulkItemsConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<{ success: boolean; error?: string | undefined }>;
  items: ContentDialogItems;
  title: ReactNode;
  description: ReactNode;
  confirmText: string;
  busyText: string;
  defaultError: string;
  onSuccess?: (() => void) | undefined;
  headerNote?: ReactNode;
  variant?: "destructive" | "default" | undefined;
}

/** Shared shell for bulk item confirms: preview list + async confirm + error. */
export function BulkItemsConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  items,
  title,
  description,
  confirmText,
  busyText,
  defaultError,
  onSuccess,
  headerNote,
  variant = "default",
}: BulkItemsConfirmDialogProps) {
  const { t } = useLingui();
  const { runConfirm, isBusy, error, reset, busyRef } = useAsyncConfirm({
    onConfirm,
    onClose,
    onSuccess,
    defaultError,
  });

  const handleClose = () => {
    if (busyRef.current) return;
    reset();
    onClose();
  };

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
        </DialogHeader>
        <DialogSection>
          <DialogDescription className="text-muted-foreground">
            {description}
          </DialogDescription>
          {headerNote}
          <DialogItemsPreview items={items} />
          <DialogErrorBox error={error} />
        </DialogSection>

        <DialogConfirmFooter
          onCancel={handleClose}
          onConfirm={runConfirm}
          isBusy={isBusy}
          variant={variant}
          cancelText={t`Cancel`}
          confirmText={confirmText}
          busyText={busyText}
        />
      </DialogContent>
    </Dialog>
  );
}
