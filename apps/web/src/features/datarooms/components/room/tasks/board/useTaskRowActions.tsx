"use client";

import { useCallback } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { type Task } from "@/features/datarooms/lib";
import { type BoardItemStatus } from "@/features/datarooms/schemas/board";
import {
  archiveBoardItem,
  duplicateBoardItem,
  restoreBoardItem,
  updateBoardItem,
} from "@/lib/actions/board";

export function useTaskRowActions({
  dataRoomId,
  organizationId,
  onTasksMutate,
}: {
  dataRoomId: string;
  organizationId: string;
  onTasksMutate: () => void;
}) {
  const { t } = useLingui();

  const handleDuplicate = useCallback(
    async (task: Task) => {
      toast.promise(
        duplicateBoardItem({
          itemId: task.id,
          dataRoomId,
          organizationId,
        }).then((result) => {
          if (!result.success) {
            throw new Error(result.error || t`Failed to duplicate task`);
          }
          onTasksMutate();
          return result;
        }),
        {
          loading: t`Duplicating task...`,
          success: t`Task duplicated (subtasks and comments are not copied)`,
          error: (error) =>
            error instanceof Error
              ? error.message
              : t`Failed to duplicate task`,
        },
      );
    },
    [dataRoomId, onTasksMutate, organizationId, t],
  );

  const handleArchive = useCallback(
    async (task: Task) => {
      const result = await archiveBoardItem({
        itemId: task.id,
        dataRoomId,
        organizationId,
      });

      if (!result.success) {
        toast.error(t`Failed to archive task`, {
          description: result.error || t`An error occurred`,
        });
        return;
      }

      toast.success(t`Task archived`, {
        action: {
          label: t`Undo`,
          onClick: () => {
            void restoreBoardItem({
              itemId: task.id,
              dataRoomId,
              organizationId,
            }).then((restored) => {
              if (!restored.success) {
                toast.error(t`Failed to restore task`, {
                  description: restored.error || t`An error occurred`,
                });
                return;
              }
              onTasksMutate();
            });
          },
        },
      });
      onTasksMutate();
    },
    [dataRoomId, onTasksMutate, organizationId, t],
  );

  const handleRestore = useCallback(
    async (task: Task) => {
      const result = await restoreBoardItem({
        itemId: task.id,
        dataRoomId,
        organizationId,
      });

      if (!result.success) {
        toast.error(t`Failed to restore task`, {
          description: result.error || t`An error occurred`,
        });
        return;
      }

      onTasksMutate();
    },
    [dataRoomId, onTasksMutate, organizationId, t],
  );

  const handleToggleComplete = useCallback(
    async (task: Task) => {
      // Board status must not drift from the firm request gate.
      if (task.requestStatus) {
        toast.error(t`Finish or waive the file request to change status`);
        return;
      }
      const isComplete = task.status === "COMPLETE";
      const nextStatus: BoardItemStatus = isComplete ? "OPEN" : "COMPLETE";

      const result = await updateBoardItem({
        itemId: task.id,
        dataRoomId,
        organizationId,
        status: nextStatus,
      });

      if (!result.success) {
        toast.error(t`Failed to update task`, {
          description: result.error || t`An error occurred`,
        });
        return;
      }

      onTasksMutate();
    },
    [dataRoomId, onTasksMutate, organizationId, t],
  );

  return {
    handleDuplicate,
    handleArchive,
    handleRestore,
    handleToggleComplete,
  };
}
