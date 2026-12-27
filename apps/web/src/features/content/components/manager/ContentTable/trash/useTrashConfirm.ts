"use client";

import {
  useCallback,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import type { ContentNodeRow } from "@/features/content/server/queries/shared/contentNodes";

export type TrashConfirmState = {
  mode: "restore-all" | "empty";
  rows: ContentNodeRow[];
  error?: string | undefined;
};

type UseTrashConfirmArgs = {
  trashConfirm: TrashConfirmState | null;
  setTrashConfirm: Dispatch<SetStateAction<TrashConfirmState | null>>;
  isTrashBusy: boolean;
  setIsTrashBusy: Dispatch<SetStateAction<boolean>>;
  fetchGenerationRef: RefObject<number>;
  trashAbortRef: RefObject<AbortController | null>;
  clearTrashRows: (
    rows: ContentNodeRow[],
    mode: "restore-all" | "empty",
  ) => Promise<{
    success: boolean;
    completedNodeIds?: string[] | undefined;
    error?: string | undefined;
  }>;
  fetchTrashRows: (signal: AbortSignal) => Promise<{ rows: ContentNodeRow[] }>;
};

export function useTrashConfirm({
  trashConfirm,
  setTrashConfirm,
  isTrashBusy,
  setIsTrashBusy,
  fetchGenerationRef,
  trashAbortRef,
  clearTrashRows,
  fetchTrashRows,
}: UseTrashConfirmArgs) {
  const { t } = useLingui();

  const runTrashConfirm = useCallback(async () => {
    if (!trashConfirm || isTrashBusy) return;
    const { mode } = trashConfirm;
    const generation = fetchGenerationRef.current;
    setIsTrashBusy(true);
    try {
      let currentRows = trashConfirm.rows;
      // Loop fetch->clear until trash is empty (bounded; refetch decides progress).
      for (let cycle = 0; cycle < 20; cycle += 1) {
        let result: Awaited<ReturnType<typeof clearTrashRows>>;
        try {
          result = await clearTrashRows(currentRows, mode);
        } catch (error) {
          if (generation !== fetchGenerationRef.current) return;
          setTrashConfirm((prev) =>
            prev
              ? {
                  mode,
                  rows: currentRows,
                  error:
                    error instanceof Error
                      ? error.message
                      : mode === "empty"
                        ? t`Failed to empty trash`
                        : t`Failed to restore items`,
                }
              : prev,
          );
          return;
        }
        if (generation !== fetchGenerationRef.current) return;
        if (!result.success) {
          const done = new Set(result.completedNodeIds ?? []);
          const remaining = currentRows.filter((row) => !done.has(row.nodeId));
          setTrashConfirm((prev) =>
            prev
              ? {
                  mode,
                  rows: remaining.length > 0 ? remaining : prev.rows,
                  error:
                    result.error ??
                    (mode === "empty"
                      ? t`Failed to empty trash`
                      : t`Failed to restore items`),
                }
              : prev,
          );
          return;
        }
        const controller = new AbortController();
        trashAbortRef.current = controller;
        let freshRows: Awaited<ReturnType<typeof fetchTrashRows>>["rows"];
        try {
          ({ rows: freshRows } = await fetchTrashRows(controller.signal));
        } catch (error) {
          if (generation !== fetchGenerationRef.current) return;
          setTrashConfirm((prev) =>
            prev
              ? {
                  mode,
                  rows: currentRows,
                  error:
                    error instanceof Error
                      ? error.message
                      : mode === "empty"
                        ? t`Failed to empty trash`
                        : t`Failed to restore items`,
                }
              : prev,
          );
          return;
        }
        const fresh = freshRows;
        if (generation !== fetchGenerationRef.current) return;
        const nextRows =
          mode === "restore-all"
            ? fresh.filter((row) => row.kind !== "section")
            : fresh;
        if (nextRows.length === 0) {
          toast.success(
            mode === "empty" ? t`Trash emptied` : t`Items restored`,
          );
          setTrashConfirm(null);
          return;
        }
        if (nextRows.length >= currentRows.length) {
          toast.message(t`Some items remain in trash`);
          setTrashConfirm({ mode, rows: nextRows });
          return;
        }
        currentRows = nextRows;
        setTrashConfirm({ mode, rows: nextRows });
      }
      toast.message(t`Some items remain in trash`);
    } finally {
      setIsTrashBusy(false);
    }
  }, [
    clearTrashRows,
    fetchGenerationRef,
    fetchTrashRows,
    isTrashBusy,
    setTrashConfirm,
    setIsTrashBusy,
    t,
    trashAbortRef,
    trashConfirm,
  ]);

  return runTrashConfirm;
}
