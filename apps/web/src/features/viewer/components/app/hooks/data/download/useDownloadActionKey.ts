"use client";

import * as React from "react";

import { createActionKey } from "@/lib/query/mutations";

type DownloadAction = { id: string; eventTime: number };

/** A fresh analytics action id per download intent, so concurrent downloads
 * cannot collapse into one event id. */
export function useDownloadActionKey() {
  const actionRef = React.useRef<DownloadAction | null>(null);

  const start = React.useCallback((): DownloadAction => {
    actionRef.current = { id: createActionKey(), eventTime: Date.now() };
    return actionRef.current;
  }, []);

  const clear = React.useCallback(() => {
    actionRef.current = null;
  }, []);

  return { start, clear };
}
