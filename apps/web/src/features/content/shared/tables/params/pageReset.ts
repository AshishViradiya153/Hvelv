"use client";

import { useEffect, useRef } from "react";

import { flushNuqsUpdates, type NuqsUpdate } from "@hvelv/shared/lib/nuqs";

export function useResetPageOnFilter(
  filterKey: string,
  page: number,
  setPage: (page: number) => void | Promise<unknown> | NuqsUpdate,
  clearCursors?: () => NuqsUpdate,
) {
  const previousFilterKey = useRef(filterKey);
  useEffect(() => {
    if (previousFilterKey.current === filterKey) return;
    previousFilterKey.current = filterKey;

    const updates: NuqsUpdate[] = [];
    if (clearCursors) updates.push(clearCursors());
    if (page !== 1) {
      updates.push(setPage(1) as NuqsUpdate);
    }
    if (updates.length > 0) {
      flushNuqsUpdates(...updates);
    }
  }, [filterKey, page, setPage, clearCursors]);
}

export function useResetPageBeyondCount(
  page: number,
  pageCount: number,
  setPage: (page: number) => void | Promise<unknown> | NuqsUpdate,
  clearCursors?: (() => NuqsUpdate) | undefined,
  opts?: { enabled?: boolean | undefined } | undefined,
) {
  const enabled = opts?.enabled ?? true;
  useEffect(() => {
    // Disabled while pending: a derived pageCount of 1 would reset valid deep pages.
    if (!enabled) return;
    if (page <= pageCount) return;
    const updates: NuqsUpdate[] = [];
    if (clearCursors) updates.push(clearCursors());
    // Land on the last real page, not page 1.
    updates.push(setPage(Math.max(1, pageCount)) as NuqsUpdate);
    flushNuqsUpdates(...updates);
  }, [enabled, page, pageCount, setPage, clearCursors]);
}
