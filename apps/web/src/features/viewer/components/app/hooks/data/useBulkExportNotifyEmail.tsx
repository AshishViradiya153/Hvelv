"use client";

import * as React from "react";
import { toast } from "sonner";

import { BulkExportEmailDialog } from "@/features/viewer/components/app/dialogs/BulkExportEmailDialog";
import {
  confirmViewerExportNotify,
  type ViewerExportNotify,
} from "@/features/viewer/shared/downloads/notify/viewerExportNotify.ts";

import { useViewerMessages } from "./useViewerMessages";

export type BulkExportNotify = ViewerExportNotify;

export function useBulkExportNotifyEmail(
  viewerEmail: string | null | undefined,
) {
  const messages = useViewerMessages();
  const [open, setOpen] = React.useState(false);
  const [knownEmail, setKnownEmail] = React.useState(viewerEmail);
  const deferredRef = React.useRef<{
    resolve: (value: BulkExportNotify) => void;
    reject: () => void;
  } | null>(null);

  const [prevViewerEmail, setPrevViewerEmail] = React.useState(viewerEmail);
  if (viewerEmail !== prevViewerEmail) {
    setPrevViewerEmail(viewerEmail);
    setKnownEmail(viewerEmail);
  }

  const pendingRef = React.useRef<Promise<BulkExportNotify> | null>(null);

  React.useEffect(() => {
    return () => {
      deferredRef.current?.reject();
      deferredRef.current = null;
      pendingRef.current = null;
    };
  }, []);

  const resolveNotifyEmail = React.useCallback(async () => {
    if (pendingRef.current) return pendingRef.current;
    setOpen(true);
    const pending = new Promise<BulkExportNotify>((resolve, reject) => {
      deferredRef.current = { resolve, reject };
    });
    pendingRef.current = pending;
    try {
      return await pending;
    } finally {
      if (pendingRef.current === pending) pendingRef.current = null;
    }
  }, []);

  const onDialogConfirm = React.useCallback(
    (email: string, emailOptIn: boolean) => {
      const result = confirmViewerExportNotify({
        knownEmail,
        typedEmail: email,
        emailOptIn,
      });
      if (!result.ok) {
        toast.error(messages.invalidEmail);
        return;
      }
      if (result.value.email) {
        setKnownEmail(result.value.email);
      }
      deferredRef.current?.resolve(result.value);
      deferredRef.current = null;
      pendingRef.current = null;
      setOpen(false);
    },
    [knownEmail, messages.invalidEmail],
  );

  const onDialogOpenChange = React.useCallback((next: boolean) => {
    if (!next) {
      if (deferredRef.current) {
        deferredRef.current.reject();
        deferredRef.current = null;
        pendingRef.current = null;
      }
      setOpen(false);
      return;
    }
    setOpen(true);
  }, []);

  const exportEmailDialog = (
    <BulkExportEmailDialog
      open={open}
      onOpenChange={onDialogOpenChange}
      onConfirm={onDialogConfirm}
      knownEmail={knownEmail}
    />
  );

  return { resolveNotifyEmail, exportEmailDialog };
}
