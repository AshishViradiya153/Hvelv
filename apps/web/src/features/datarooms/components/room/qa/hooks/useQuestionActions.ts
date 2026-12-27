"use client";

import { useCallback, useState, useTransition } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import type { RoomQuestion } from "@/features/content/server";
import { deleteQuestion } from "@/lib/actions/deleteQuestion";
import { updateQuestion } from "@/lib/actions/room-qa";

import { invalidateQACache, shouldOpenResponseDialog } from "../qaValidation";

export type ResponseQuestion = {
  id: string;
  question: string;
  draftAnswerId?: string | undefined;
  draftAnswer?: string | undefined;
  isViewerQuestion?: boolean | undefined;
};

export function useQuestionActions({
  dataRoomId,
  organizationId,
  organizationSlug,
  onDeleted,
}: {
  dataRoomId: string;
  organizationId: string;
  organizationSlug: string;
  onDeleted?: ((questionId: string) => void) | undefined;
}) {
  const { t } = useLingui();
  const [isPending, startTransition] = useTransition();
  const [pendingIds, setPendingIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [responseQuestion, setResponseQuestion] =
    useState<ResponseQuestion | null>(null);
  const [deleteQuestionId, setDeleteQuestionId] = useState<string | null>(null);

  // Per-row pending: only this question is disabled.
  const runQuestionAction = useCallback(
    (questionId: string, task: () => Promise<void>) => {
      setPendingIds((previous) => new Set(previous).add(questionId));
      startTransition(async () => {
        try {
          await task();
        } finally {
          setPendingIds((previous) => {
            const next = new Set(previous);
            next.delete(questionId);
            return next;
          });
        }
      });
    },
    [],
  );

  const handleTogglePublish = useCallback(
    (question: RoomQuestion) => {
      const newPublishedStatus = !question.isPublished;

      runQuestionAction(question.id, async () => {
        try {
          const result = await updateQuestion({
            questionId: question.id,
            dataRoomId,
            organizationId,
            isPublished: newPublishedStatus,
          });

          if (!result.success) {
            if (shouldOpenResponseDialog(result)) {
              setResponseQuestion({
                id: question.id,
                question: question.question,
                draftAnswerId: question.draftAnswer?.id,
                draftAnswer: question.draftAnswer?.answer,
                isViewerQuestion: question.viewer !== null,
              });
              return;
            }

            toast.error(t`Failed to update question`, {
              description: result.error || t`An error occurred`,
            });
            return;
          }

          toast.success(
            newPublishedStatus
              ? t`Question published successfully`
              : t`Question unpublished successfully`,
          );
          await invalidateQACache(organizationSlug, dataRoomId);
        } catch (error) {
          console.error("Error updating question:", error);
          toast.error(t`Failed to update question`, {
            description: t`An unexpected error occurred`,
          });
        }
      });
    },
    [dataRoomId, organizationId, organizationSlug, runQuestionAction, t],
  );

  const handleUpdateStatus = useCallback(
    (
      question: RoomQuestion,
      newStatus: "OPEN" | "IN_PROGRESS" | "ANSWERED" | "CLOSED",
    ) => {
      runQuestionAction(question.id, async () => {
        try {
          const result = await updateQuestion({
            questionId: question.id,
            dataRoomId,
            organizationId,
            status: newStatus,
          });

          if (!result.success) {
            toast.error(t`Failed to update status`, {
              description: result.error || t`An error occurred`,
            });
            return;
          }

          toast.success(t`Status updated successfully`);
          await invalidateQACache(organizationSlug, dataRoomId);
        } catch (error) {
          console.error("Error updating status:", error);
          toast.error(t`Failed to update status`, {
            description: t`An unexpected error occurred`,
          });
        }
      });
    },
    [dataRoomId, organizationId, organizationSlug, runQuestionAction, t],
  );

  const handleUpdatePriority = useCallback(
    (
      question: RoomQuestion,
      newPriority: "LOW" | "NORMAL" | "HIGH" | "URGENT",
    ) => {
      runQuestionAction(question.id, async () => {
        try {
          const result = await updateQuestion({
            questionId: question.id,
            dataRoomId,
            organizationId,
            priority: newPriority,
          });

          if (!result.success) {
            toast.error(t`Failed to update priority`, {
              description: result.error || t`An error occurred`,
            });
            return;
          }

          toast.success(t`Priority updated successfully`);
          await invalidateQACache(organizationSlug, dataRoomId);
        } catch (error) {
          console.error("Error updating priority:", error);
          toast.error(t`Failed to update priority`, {
            description: t`An unexpected error occurred`,
          });
        }
      });
    },
    [dataRoomId, organizationId, organizationSlug, runQuestionAction, t],
  );

  const handleUpdateAssignedTo = useCallback(
    (question: RoomQuestion, assignedToId: string | null) => {
      runQuestionAction(question.id, async () => {
        try {
          const result = await updateQuestion({
            questionId: question.id,
            dataRoomId,
            organizationId,
            assignedToId,
          });

          if (!result.success) {
            toast.error(t`Failed to update assignment`, {
              description: result.error || t`An error occurred`,
            });
            return;
          }

          toast.success(t`Assignment updated successfully`);
          await invalidateQACache(organizationSlug, dataRoomId);
        } catch (error) {
          console.error("Error updating assignment:", error);
          toast.error(t`Failed to update assignment`, {
            description: t`An unexpected error occurred`,
          });
        }
      });
    },
    [dataRoomId, organizationId, organizationSlug, runQuestionAction, t],
  );

  const handleDelete = useCallback(
    (questionId: string) => {
      const deletePromise = deleteQuestion({
        questionId,
        dataRoomId,
        organizationId,
      });

      toast.promise(deletePromise, {
        loading: t`Deleting question...`,
        success: async (result) => {
          if (result.success) {
            setDeleteQuestionId(null);
            onDeleted?.(questionId);
            await invalidateQACache(organizationSlug, dataRoomId);
            return t`Question deleted successfully`;
          }
          throw new Error(result.error || t`Failed to delete question`);
        },
        error: (error) => {
          return error instanceof Error
            ? error.message
            : t`Failed to delete question`;
        },
      });
    },
    [dataRoomId, onDeleted, organizationId, organizationSlug, t],
  );

  return {
    isPending,
    pendingIds,
    responseQuestion,
    setResponseQuestion,
    deleteQuestionId,
    setDeleteQuestionId,
    handleTogglePublish,
    handleUpdateStatus,
    handleUpdatePriority,
    handleUpdateAssignedTo,
    handleDelete,
  };
}
