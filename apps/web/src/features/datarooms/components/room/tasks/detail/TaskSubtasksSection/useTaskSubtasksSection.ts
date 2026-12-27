"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import useTaskSubtasks, {
  type Subtasks,
} from "@/features/datarooms/hooks/tasks/useTaskSubtasks";
import {
  boardStatusDropdownOptions,
  type BoardTaskStatus,
} from "@/features/datarooms/lib";
import { moveItemAtIndex } from "@/features/datarooms/shared/ordering/contentReorder.ts";
import {
  createBoardItem,
  deleteBoardItem,
  duplicateBoardItem,
  rebalanceBoardItem,
  updateBoardItem,
  type BoardSubtaskRecord,
} from "@/lib/actions/board";
import { setKeyData } from "@/lib/query/invalidation";
import { createActionKey } from "@/lib/query/mutations";

import { useDebouncedPersist } from "../../manage/useDebouncedPersist";
import { isSubtaskComplete } from "./subtaskShared";

const EMPTY_VISIBLE_SUBTASKS: ReturnType<typeof useTaskSubtasks>["subtasks"] =
  [];

interface TaskSubtasksSectionOptions {
  parentTaskId: string | null;
  dataRoomId: string;
  organizationId: string;
  organizationSlug: string;
  disabled: boolean;
  onTasksMutate?: (() => void) | undefined;
}

function getBoardActionError(
  result: { success: boolean; error?: string | undefined },
  fallback: string,
): string {
  if (result.success) return fallback;
  return result.error ?? fallback;
}

function useSubtaskActionFeedback() {
  const { t } = useLingui();

  return useCallback(
    (
      title: string,
      result?:
        | { error?: string | undefined }
        | { error?: string | undefined; success?: boolean | undefined },
    ) => {
      toast.error(title, {
        description: getBoardActionError(
          {
            success: false,
            error: result?.error,
          },
          t`An error occurred`,
        ),
      });
    },
    [t],
  );
}

export function useTaskSubtasksSection({
  parentTaskId,
  dataRoomId,
  organizationId,
  organizationSlug,
  disabled,
  onTasksMutate,
}: TaskSubtasksSectionOptions) {
  const { t, i18n } = useLingui();
  const showSubtaskError = useSubtaskActionFeedback();

  const statusOptions = useMemo(
    () => boardStatusDropdownOptions((message) => i18n._(message)),
    [i18n],
  );
  const { subtasks, isPending, refetch, key } = useTaskSubtasks({
    organizationSlug,
    organizationId,
    dataroomId: dataRoomId,
    parentItemId: parentTaskId,
    enabled: !disabled,
  });
  const [isAdding, setIsAdding] = useState(false);
  const [focusSubtaskId, setFocusSubtaskId] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const queryClient = useQueryClient();

  // Cancel -> snapshot -> patch (the optimisticMutationOptions discipline):
  // an in-flight refetch must not overwrite the patch, and failures roll
  // back to the snapshot instead of refetching under concurrent edits.
  const patchSubtasks = useCallback(
    async (
      updater: Subtasks | ((current?: Subtasks) => Subtasks),
    ): Promise<Subtasks | undefined> => {
      if (!key) return undefined;
      await queryClient.cancelQueries({ queryKey: [key] });
      const previous = queryClient.getQueryData<Subtasks>([key]);
      void setKeyData(key, updater);
      return previous;
    },
    [key, queryClient],
  );

  const restoreSubtasks = useCallback(
    (snapshot: Subtasks | undefined) => {
      if (!key || !snapshot) return;
      void setKeyData(key, snapshot);
    },
    [key],
  );

  const createKeyRef = useRef<string | null>(null);
  const duplicateKeyRef = useRef<string | null>(null);

  const persistSubtaskTitleNow = useCallback(
    async (subtaskId: string, title: string): Promise<boolean> => {
      try {
        const result = await updateBoardItem({
          itemId: subtaskId,
          dataRoomId,
          organizationId,
          title,
        });

        if (!result.success) {
          showSubtaskError(t`Failed to save subtask`, result);
          return false;
        }
        return true;
      } catch (error) {
        showSubtaskError(t`Failed to save subtask`, {
          error: error instanceof Error ? error.message : undefined,
        });
        return false;
      }
    },
    [dataRoomId, organizationId, showSubtaskError, t],
  );

  const {
    schedule: scheduleSubtaskSave,
    cancelPending: cancelPendingTitlePersist,
  } = useDebouncedPersist(async (subtaskId: string, title: string) => {
    const ok = await persistSubtaskTitleNow(subtaskId, title);
    if (!ok) void refetch();
  });

  const handleTitleDraftChange = useCallback(
    (subtaskId: string, title: string) => {
      scheduleSubtaskSave(subtaskId, title);
    },
    [scheduleSubtaskSave],
  );

  const handleTitleCommit = useCallback(
    (subtaskId: string, title: string) => {
      setFocusSubtaskId((current) => (current === subtaskId ? null : current));
      void (async () => {
        const snapshot = await patchSubtasks((current) => ({
          subtasks: (current?.subtasks ?? []).map((item) =>
            item.id === subtaskId ? { ...item, title } : item,
          ),
        }));
        const ok = await persistSubtaskTitleNow(subtaskId, title);
        if (!ok) restoreSubtasks(snapshot);
      })();
    },
    [patchSubtasks, persistSubtaskTitleNow, restoreSubtasks],
  );

  const handleStatusChange = useCallback(
    async (subtaskId: string, nextStatus: BoardTaskStatus) => {
      const snapshot = await patchSubtasks((current) => ({
        subtasks: (current?.subtasks ?? []).map((item) =>
          item.id === subtaskId ? { ...item, status: nextStatus } : item,
        ),
      }));

      try {
        const result = await updateBoardItem({
          itemId: subtaskId,
          dataRoomId,
          organizationId,
          status: nextStatus,
        });

        if (!result.success) {
          restoreSubtasks(snapshot);
          showSubtaskError(t`Failed to update subtask`, result);
        }
      } catch (error) {
        restoreSubtasks(snapshot);
        showSubtaskError(t`Failed to update subtask`, {
          error: error instanceof Error ? error.message : undefined,
        });
      }
    },
    [
      dataRoomId,
      organizationId,
      patchSubtasks,
      restoreSubtasks,
      showSubtaskError,
      t,
    ],
  );

  const handleToggleComplete = useCallback(
    (subtask: BoardSubtaskRecord) => {
      const nextStatus = isSubtaskComplete(subtask.status)
        ? "OPEN"
        : "COMPLETE";
      void handleStatusChange(subtask.id, nextStatus);
    },
    [handleStatusChange],
  );

  const handleAddSubtask = useCallback(async () => {
    if (!parentTaskId || disabled) return;

    setIsAdding(true);
    try {
      const untitledLabel = t`Untitled subtask`;
      createKeyRef.current ??= createActionKey();
      const result = await createBoardItem({
        title: untitledLabel,
        status: "OPEN",
        parentItemId: parentTaskId,
        dataRoomId,
        organizationId,
        idempotencyKey: createKeyRef.current,
      });

      if (!result.success) {
        showSubtaskError(t`Failed to add subtask`, result);
        return;
      }
      createKeyRef.current = null;

      onTasksMutate?.();
      void refetch();
      setFocusSubtaskId(result.data.id);
    } catch (error) {
      console.error("Error adding subtask:", error);
      toast.error(t`Failed to add subtask`);
    } finally {
      setIsAdding(false);
    }
  }, [
    dataRoomId,
    disabled,
    onTasksMutate,
    organizationId,
    parentTaskId,
    refetch,
    showSubtaskError,
    t,
  ]);

  const handleDuplicate = useCallback(
    async (subtaskId: string) => {
      duplicateKeyRef.current ??= createActionKey();
      const result = await duplicateBoardItem({
        itemId: subtaskId,
        dataRoomId,
        organizationId,
        idempotencyKey: duplicateKeyRef.current,
      });

      if (!result.success) {
        showSubtaskError(t`Failed to duplicate subtask`, result);
        return;
      }
      duplicateKeyRef.current = null;

      toast.success(t`Subtask duplicated`);
      void refetch();
      onTasksMutate?.();
    },
    [dataRoomId, onTasksMutate, organizationId, refetch, showSubtaskError, t],
  );

  const handleDeleteRequest = useCallback((subtaskId: string) => {
    setDeleteTargetId(subtaskId);
  }, []);

  const handleDelete = useCallback(async () => {
    if (!deleteTargetId) return;

    const result = await deleteBoardItem({
      itemId: deleteTargetId,
      dataRoomId,
      organizationId,
    });

    if (!result.success) {
      showSubtaskError(t`Failed to delete subtask`, result);
      return;
    }

    void patchSubtasks((current) => ({
      subtasks: (current?.subtasks ?? []).filter(
        (item) => item.id !== deleteTargetId,
      ),
    }));
    onTasksMutate?.();
    setDeleteTargetId(null);
  }, [
    dataRoomId,
    deleteTargetId,
    onTasksMutate,
    organizationId,
    patchSubtasks,
    showSubtaskError,
    t,
  ]);

  // Subtask display order is canonical (orderIndex-ASC): no conversion.
  const handleReorder = useCallback(
    async (move: { activeIndex: number; overIndex: number }) => {
      if (!parentTaskId || move.activeIndex === move.overIndex) return;

      const current = subtasks;
      const active = current[move.activeIndex];
      const over = current[move.overIndex];
      if (!active || !over) return;

      const snapshot = await patchSubtasks({
        subtasks: moveItemAtIndex(current, move.activeIndex, move.overIndex),
      });

      try {
        const result = await rebalanceBoardItem({
          itemId: active.id,
          overItemId: over.id,
          placeBefore: move.activeIndex > move.overIndex,
          parentItemId: parentTaskId,
          dataRoomId,
          organizationId,
        });

        if (!result.success) {
          restoreSubtasks(snapshot);
          showSubtaskError(t`Failed to reorder subtasks`, result);
        } else {
          onTasksMutate?.();
        }
      } catch (error) {
        restoreSubtasks(snapshot);
        showSubtaskError(t`Failed to reorder subtasks`, {
          error: error instanceof Error ? error.message : undefined,
        });
      }
    },
    [
      dataRoomId,
      onTasksMutate,
      organizationId,
      parentTaskId,
      patchSubtasks,
      restoreSubtasks,
      showSubtaskError,
      subtasks,
      t,
    ],
  );

  const isSectionDisabled = disabled || !parentTaskId;
  const visibleSubtasks = isSectionDisabled ? EMPTY_VISIBLE_SUBTASKS : subtasks;
  const showLoading = Boolean(parentTaskId) && Boolean(key) && isPending;

  return {
    statusOptions,
    isSectionDisabled,
    visibleSubtasks,
    showLoading,
    focusSubtaskId,
    setFocusSubtaskId,
    deleteTargetId,
    setDeleteTargetId,
    isAdding,
    handleTitleDraftChange,
    handleTitleDiscardEdit: cancelPendingTitlePersist,
    handleTitleCommit,
    handleToggleComplete,
    handleStatusChange,
    handleReorder,
    handleDuplicate,
    handleDeleteRequest,
    handleDelete,
    handleAddSubtask,
  };
}
