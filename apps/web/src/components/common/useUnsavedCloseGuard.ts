"use client";

import { useCallback, useState } from "react";

type UnsavedCloseGuardOptions = {
  hasChanges: () => boolean;
  onClose: () => void;
  onReset?: (() => void) | undefined;
};

export function useUnsavedCloseGuard({
  hasChanges,
  onClose,
  onReset,
}: UnsavedCloseGuardOptions) {
  const [showCloseDialog, setShowCloseDialog] = useState(false);

  const requestClose = useCallback(() => {
    if (hasChanges()) {
      setShowCloseDialog(true);
      return;
    }
    onReset?.();
    onClose();
  }, [hasChanges, onClose, onReset]);

  const discardAndClose = useCallback(() => {
    onReset?.();
    setShowCloseDialog(false);
    onClose();
  }, [onClose, onReset]);

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open) requestClose();
    },
    [requestClose],
  );

  const guardDismiss = useCallback(
    (e: { preventDefault: () => void }) => {
      if (!hasChanges()) return;
      e.preventDefault();
      setShowCloseDialog(true);
    },
    [hasChanges],
  );

  return {
    showCloseDialog,
    setShowCloseDialog,
    requestClose,
    discardAndClose,
    handleOpenChange,
    guardDismiss,
  };
}
