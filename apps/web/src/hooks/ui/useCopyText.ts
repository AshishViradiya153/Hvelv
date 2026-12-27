"use client";

import { useCallback, useEffect, useState } from "react";

import { copyToClipboard } from "@hvelv/ui/lib/utils";

const DEFAULT_RESET_MS = 2000;

export function useCopyText(options?: {
  onError?: ((err: unknown) => void) | undefined;
  resetMs?: number | undefined;
}) {
  const [copied, setCopied] = useState(false);
  const resetMs = options?.resetMs ?? DEFAULT_RESET_MS;

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), resetMs);
    return () => window.clearTimeout(id);
  }, [copied, resetMs]);

  const reset = useCallback(() => setCopied(false), []);

  const copy = useCallback(
    (text: string) => {
      copyToClipboard(text, () => setCopied(true), options?.onError);
    },
    [options?.onError],
  );

  return { copied, copy, reset };
}
