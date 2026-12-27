"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import type { ContentNodeRow } from "@/features/content/server/queries/shared/contentNodes";
import { isAbortError } from "@/lib/api/clientErrors";

import { useTrashConfirm, type TrashConfirmState } from "./useTrashConfirm";

type ClearTrashRows = (
  rows: ContentNodeRow[],
  mode: "restore-all" | "empty",
) => Promise<{
  success: boolean;
  completedNodeIds?: string[] | undefined;
  error?: string | undefined;
}>;

type UseTrashActionsArgs = {
  selectionScopeKey: string | null | undefined;
  fetchTrashRows: (signal: AbortSignal) => Promise<{ rows: ContentNodeRow[] }>;
  clearTrashRows: ClearTrashRows;
  hasTrashRecovery: boolean;
  canPermanentDeleteInTrash: boolean;
  onTrashLocked: () => void;
};

/** Whole-trash orchestration: loads the folder's trash for restore-all /
 *  empty-trash, then delegates the confirm loop to useTrashConfirm. */
export function useTrashActions({
  selectionScopeKey,
  fetchTrashRows,
  clearTrashRows,
  hasTrashRecovery,
  canPermanentDeleteInTrash,
  onTrashLocked,
}: UseTrashActionsArgs) {
  const { t } = useLingui();
  const [trashConfirm, setTrashConfirm] = useState<TrashConfirmState | null>(
    null,
  );
  const [isTrashBusy, setIsTrashBusy] = useState(false);
  const [isTrashLoading, setIsTrashLoading] = useState<
    "restore-all" | "empty" | null
  >(null);
  const trashAbortRef = useRef<AbortController | null>(null);

  // In-flight trash fetches belong to the scope that started them.
  const fetchGenerationRef = useRef(0);
  const prevScopeRef = useRef(selectionScopeKey);
  useLayoutEffect(() => {
    if (prevScopeRef.current === selectionScopeKey) return;
    prevScopeRef.current = selectionScopeKey;
    fetchGenerationRef.current += 1;
    trashAbortRef.current?.abort();
  }, [selectionScopeKey]);
  useEffect(() => () => trashAbortRef.current?.abort(), []);

  const handleTrashAction = useCallback(
    async (mode: "restore-all" | "empty") => {
      if (isTrashLoading !== null) return;
      if (mode === "restore-all" && !hasTrashRecovery) {
        onTrashLocked();
        return;
      }
      if (mode === "empty" && !canPermanentDeleteInTrash) {
        toast.error(t`Only admins and owners can permanently delete.`);
        return;
      }
      const controller = new AbortController();
      const generation = fetchGenerationRef.current;
      trashAbortRef.current = controller;
      setIsTrashLoading(mode);
      try {
        const { rows } = await fetchTrashRows(controller.signal);
        if (generation !== fetchGenerationRef.current) return;
        // Restore operates on documents/folders; sections have no restore.
        const trashRows =
          mode === "restore-all"
            ? rows.filter((row) => row.kind !== "section")
            : rows;
        if (trashRows.length === 0) {
          toast.message(t`Trash is empty`);
          return;
        }
        setTrashConfirm({ mode, rows: trashRows });
      } catch (error) {
        if (generation === fetchGenerationRef.current && !isAbortError(error)) {
          toast.error(t`Could not load trash items`);
        }
      } finally {
        setIsTrashLoading(null);
        if (trashAbortRef.current === controller) {
          trashAbortRef.current = null;
        }
      }
    },
    [
      canPermanentDeleteInTrash,
      fetchGenerationRef,
      fetchTrashRows,
      hasTrashRecovery,
      isTrashLoading,
      onTrashLocked,
      t,
    ],
  );

  const runTrashConfirm = useTrashConfirm({
    trashConfirm,
    setTrashConfirm,
    isTrashBusy,
    setIsTrashBusy,
    fetchGenerationRef,
    trashAbortRef,
    clearTrashRows,
    fetchTrashRows,
  });

  return {
    trashConfirm,
    setTrashConfirm,
    isTrashBusy,
    isTrashLoading,
    handleTrashAction,
    runTrashConfirm,
  };
}
