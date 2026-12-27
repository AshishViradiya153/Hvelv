"use client";

import { useCallback, useRef, useState } from "react";
import { useLingui } from "@lingui/react/macro";

interface AsyncConfirmOutcome {
  success: boolean;
  error?: string | undefined;
}

interface AsyncConfirmOptions {
  onConfirm: () => Promise<AsyncConfirmOutcome>;
  onClose: () => void;
  onSuccess?: (() => void) | undefined;
  defaultError: string;
}

export function useAsyncConfirm({
  onConfirm,
  onClose,
  onSuccess,
  defaultError,
}: AsyncConfirmOptions) {
  const { t } = useLingui();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);

  const runConfirm = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setIsBusy(true);
    setError(null);

    try {
      const result = await onConfirm();
      if (result.success) {
        onSuccess?.();
        onClose();
      } else {
        setError(result.error || defaultError);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t`Unknown error occurred`);
    } finally {
      busyRef.current = false;
      setIsBusy(false);
    }
  }, [onConfirm, onClose, onSuccess, defaultError, t]);

  const reset = useCallback(() => {
    setError(null);
    if (!busyRef.current) {
      setIsBusy(false);
    }
  }, []);

  return { runConfirm, isBusy, error, reset, busyRef };
}
