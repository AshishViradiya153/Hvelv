"use client";

import { useCallback, useState, type RefObject } from "react";
import { useLingui } from "@lingui/react/macro";
import { useMutation } from "@tanstack/react-query";
import type { UseFormReturn } from "react-hook-form";
import { toast } from "sonner";

import type { TaskValues } from "@/features/datarooms/components/room/tasks/manage/CreateTaskSheet.schema";
import type { TaskPatch } from "@/features/datarooms/components/room/tasks/manage/useLazyTaskPersist";
import type { BoardItemAction } from "@/features/datarooms/lib/boardItemAction";
import type { BoardItemActionType } from "@/features/datarooms/schemas/board";
import {
  createBoardItemComment,
  deleteBoardItem,
  duplicateBoardItem,
} from "@/lib/actions/board";
import { deleteTaskAction } from "@/lib/actions/board/itemAction";
import {
  invalidateOrgUrls,
  invalidateRoomTasks,
} from "@/lib/query/invalidation";
import { crudMutationOptions, mutationKeys } from "@/lib/query/mutations";
import { getApiTaskCommentsUrl } from "@/lib/utils/routes/apiRoutes";

interface ActionsOptions {
  taskId: string | null;
  taskIdRef: RefObject<string | null>;
  form: UseFormReturn<TaskValues>;
  persistPatch: (patch: TaskPatch) => Promise<boolean>;
  handleClose: () => void;
  notifyTasksBoardChanged: () => void;
  setIsActionBusy: (busy: boolean) => void;
  setBoardItemAction: (action: BoardItemAction | null) => void;
  setConfigureActionType: (type: BoardItemActionType | null) => void;
  dataRoomId: string;
  organizationId: string;
  organizationSlug: string;
}

export function useActions({
  taskId,
  taskIdRef,
  form,
  persistPatch,
  handleClose,
  notifyTasksBoardChanged,
  setIsActionBusy,
  setBoardItemAction,
  setConfigureActionType,
  dataRoomId,
  organizationId,
  organizationSlug,
}: ActionsOptions) {
  const { t } = useLingui();
  const [isCompleting, setIsCompleting] = useState(false);
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const duplicateMutation = useMutation(
    crudMutationOptions({
      mutationKey: mutationKeys.tasks(
        organizationSlug,
        dataRoomId,
        "duplicate",
      ),
      mutationFn: async (itemId: string) => {
        const result = await duplicateBoardItem({
          itemId,
          dataRoomId,
          organizationId,
        });
        if (!result.success) {
          throw new Error(result.error || t`An error occurred`);
        }
        return result;
      },
      invalidate: () => invalidateRoomTasks(organizationSlug, dataRoomId),
    }),
  );
  const deleteMutation = useMutation(
    crudMutationOptions({
      mutationKey: mutationKeys.tasks(organizationSlug, dataRoomId, "delete"),
      mutationFn: async (itemId: string) => {
        const result = await deleteBoardItem({
          itemId,
          dataRoomId,
          organizationId,
        });
        if (!result.success) {
          throw new Error(result.error || t`An error occurred`);
        }
        return result;
      },
      invalidate: () => invalidateRoomTasks(organizationSlug, dataRoomId),
    }),
  );

  const { mutateAsync: duplicateMutateAsync } = duplicateMutation;
  const { mutateAsync: deleteMutateAsync } = deleteMutation;

  const handleCompleteTask = useCallback(async () => {
    if (!taskIdRef.current) return;

    setIsCompleting(true);
    try {
      form.setValue("status", "COMPLETE", { shouldDirty: true });
      const saved = await persistPatch({ status: "COMPLETE" });
      void saved;
    } finally {
      setIsCompleting(false);
    }
  }, [form, persistPatch, taskIdRef]);

  const handleDuplicate = useCallback(async () => {
    if (!taskId) return;

    setIsActionBusy(true);
    try {
      const result = await duplicateMutateAsync(taskId);

      const duplicatedTitle = result.data.title;
      toast.success(t`Task duplicated`, {
        description: t`"${duplicatedTitle}" has been created.`,
      });
      notifyTasksBoardChanged();
      handleClose();
    } catch (error) {
      console.error("Error duplicating task:", error);
      toast.error(t`Failed to duplicate task`, {
        description:
          error instanceof Error
            ? error.message
            : t`An unexpected error occurred`,
      });
    } finally {
      setIsActionBusy(false);
    }
  }, [
    duplicateMutateAsync,
    handleClose,
    notifyTasksBoardChanged,
    t,
    taskId,
    setIsActionBusy,
  ]);

  const handleRemoveBoardItemAction = useCallback(async () => {
    if (!taskId) return;

    setIsActionBusy(true);
    try {
      const result = await deleteTaskAction({
        itemId: taskId,
        dataRoomId,
        organizationId,
      });

      if (!result.success) {
        toast.error(t`Failed to remove action`, {
          description: result.error || t`An error occurred`,
        });
        return;
      }

      setBoardItemAction(null);
      setConfigureActionType(null);
      notifyTasksBoardChanged();
    } catch (error) {
      console.error("Error removing task action:", error);
      toast.error(t`Failed to remove action`);
    } finally {
      setIsActionBusy(false);
    }
  }, [
    dataRoomId,
    notifyTasksBoardChanged,
    organizationId,
    t,
    taskId,
    setBoardItemAction,
    setConfigureActionType,
    setIsActionBusy,
  ]);

  const handleBoardItemActionSaved = useCallback(
    (action: BoardItemAction) => {
      setBoardItemAction(action);
      setConfigureActionType(null);
      notifyTasksBoardChanged();
    },
    [notifyTasksBoardChanged, setBoardItemAction, setConfigureActionType],
  );

  const handleDeleteRequest = useCallback(() => {
    setShowDeleteDialog(true);
  }, []);

  const handleDelete = useCallback(async () => {
    if (!taskId) return;

    setIsActionBusy(true);
    try {
      await deleteMutateAsync(taskId);

      toast.success(t`Task deleted`);
      notifyTasksBoardChanged();
      handleClose();
    } catch (error) {
      console.error("Error deleting task:", error);
      toast.error(t`Failed to delete task`, {
        description:
          error instanceof Error
            ? error.message
            : t`An unexpected error occurred`,
      });
    } finally {
      setIsActionBusy(false);
      setShowDeleteDialog(false);
    }
  }, [
    deleteMutateAsync,
    handleClose,
    notifyTasksBoardChanged,
    t,
    taskId,
    setIsActionBusy,
  ]);

  const submitComment = useCallback(
    async (body: string) => {
      setIsSubmittingComment(true);
      try {
        let itemId = taskIdRef.current;
        if (!itemId) {
          const title = form.getValues("title").trim() || t`Untitled task`;
          const created = await persistPatch({ title });
          if (!created) return false;
          itemId = taskIdRef.current;
          if (!itemId) return false;
        }

        const result = await createBoardItemComment({
          itemId,
          dataRoomId,
          organizationId,
          body,
        });

        if (!result.success) {
          toast.error(t`Failed to add comment`, {
            description: result.error || t`An error occurred`,
          });
          return false;
        }

        await invalidateOrgUrls(
          getApiTaskCommentsUrl(organizationSlug, dataRoomId, itemId),
          organizationSlug,
        );
        notifyTasksBoardChanged();
        return true;
      } catch (error) {
        console.error("Error creating comment:", error);
        toast.error(t`Failed to add comment`, {
          description:
            error instanceof Error
              ? error.message
              : t`An unexpected error occurred`,
        });
        return false;
      } finally {
        setIsSubmittingComment(false);
      }
    },
    [
      dataRoomId,
      form,
      notifyTasksBoardChanged,
      organizationId,
      organizationSlug,
      persistPatch,
      t,
      taskIdRef,
    ],
  );

  return {
    isCompleting,
    isSubmittingComment,
    showDeleteDialog,
    setShowDeleteDialog,
    handleCompleteTask,
    handleDuplicate,
    handleDeleteRequest,
    handleDelete,
    handleRemoveBoardItemAction,
    handleBoardItemActionSaved,
    submitComment,
  };
}
