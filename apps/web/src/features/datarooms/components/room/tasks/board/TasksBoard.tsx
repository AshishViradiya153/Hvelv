"use client";

import { useCallback, useRef, useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { ListTodo } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import { ConfirmAlertDialog } from "@/components/common/ConfirmAlertDialog";
import { EmptyStateCard } from "@/components/common/EmptyStateCard";
import { useRoomReadOnly } from "@/features/datarooms/components/room/shell/ShellContext";
import { useCreateTaskSheet } from "@/features/datarooms/components/room/tasks/manage/CreateTaskSheetProvider";
import useTaskSubtasks from "@/features/datarooms/hooks/tasks/useTaskSubtasks";
import type {
  Task,
  TaskBoxFilter,
  TaskRequestAttention,
  TaskSectionSummary,
} from "@/features/datarooms/lib";
import { deleteBoardItem } from "@/lib/actions/board";

import { TaskSectionCard } from "./TaskSectionCard";

interface TasksBoardProps {
  sections: TaskSectionSummary[];
  unSectionedTaskCount: number;
  filteredTaskTotal: number;
  organizationSlug: string;
  organizationId: string;
  dataRoomId: string;
  taskFilter: TaskBoxFilter;
  attention?: TaskRequestAttention | null | undefined;
  isFetching?: boolean | undefined;
  isLoading?: boolean | undefined;
  onOpenTask: (taskId: string) => void;
  onTasksMutate: () => void;
}

export function TasksBoard({
  sections,
  unSectionedTaskCount,
  filteredTaskTotal,
  organizationSlug,
  organizationId,
  dataRoomId,
  taskFilter,
  attention = null,
  isFetching = false,
  isLoading = false,
  onOpenTask,
  onTasksMutate,
}: TasksBoardProps) {
  const { t } = useLingui();
  const readOnly = useRoomReadOnly();
  const { openCreateTaskSheet, openEditSection } = useCreateTaskSheet();
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);
  const isDeletingRef = useRef(false);
  const deleteTitle = deleteTarget?.title ?? "";
  const isFilteredEmpty = filteredTaskTotal === 0;

  const { subtasks: deleteTargetSubtasks } = useTaskSubtasks({
    organizationSlug,
    organizationId,
    dataroomId: dataRoomId,
    parentItemId: deleteTarget?.id,
    enabled: deleteTarget != null,
    includeArchived: taskFilter === "archived",
  });
  const deleteSubtaskCount = deleteTarget ? deleteTargetSubtasks.length : 0;
  const deleteCommentCount = deleteTarget?.commentCount ?? 0;
  const deleteDescription =
    deleteSubtaskCount > 0 || deleteCommentCount > 0
      ? t`This will permanently delete "${deleteTitle}" along with its ${deleteSubtaskCount} subtasks and ${deleteCommentCount} comments. This action cannot be undone.`
      : deleteTarget
        ? t`This will permanently delete "${deleteTitle}". This action cannot be undone.`
        : t`This will permanently delete this task. This action cannot be undone.`;

  const showGeneral =
    isLoading || sections.length > 0 || unSectionedTaskCount > 0;
  const showEmptyState = !isLoading && isFilteredEmpty && sections.length === 0;

  const handleConfirm = useCallback(async () => {
    if (!deleteTarget) return;

    isDeletingRef.current = true;
    try {
      const result = await deleteBoardItem({
        itemId: deleteTarget.id,
        dataRoomId,
        organizationId,
      });

      if (!result.success) {
        toast.error(t`Failed to delete task`, {
          description: result.error || t`An error occurred`,
        });
        return;
      }

      toast.success(t`Task deleted`);
      setDeleteTarget(null);
      onTasksMutate();
    } catch {
      toast.error(t`Failed to delete task`);
    } finally {
      isDeletingRef.current = false;
    }
  }, [dataRoomId, deleteTarget, onTasksMutate, organizationId, t]);

  return (
    <>
      <div
        className={cn("flex flex-1 flex-col gap-4", isFetching && "opacity-70")}
        aria-busy={isLoading || undefined}
      >
        {showEmptyState ? (
          <EmptyStateCard
            fullHeight={false}
            icon={ListTodo}
            title={<Trans>No tasks match your filters</Trans>}
            description={<Trans>Try adjusting your search or filters.</Trans>}
          />
        ) : (
          <>
            {showGeneral ? (
              <TaskSectionCard
                variant="ungrouped"
                taskCount={unSectionedTaskCount}
                organizationSlug={organizationSlug}
                organizationId={organizationId}
                dataRoomId={dataRoomId}
                taskFilter={taskFilter}
                attention={attention}
                readOnly={readOnly}
                onOpenTask={onOpenTask}
                onDeleteTask={setDeleteTarget}
                onTasksMutate={onTasksMutate}
                onAddTask={openCreateTaskSheet}
                isFilteredEmpty={isFilteredEmpty}
                isLoading={isLoading}
              />
            ) : null}

            {!isLoading &&
              sections.map((section) => (
                <TaskSectionCard
                  key={section.id}
                  variant="section"
                  section={section}
                  taskCount={section.taskCount}
                  organizationSlug={organizationSlug}
                  organizationId={organizationId}
                  dataRoomId={dataRoomId}
                  taskFilter={taskFilter}
                  attention={attention}
                  readOnly={readOnly}
                  onOpenTask={onOpenTask}
                  onDeleteTask={setDeleteTarget}
                  onTasksMutate={onTasksMutate}
                  onAddTask={openCreateTaskSheet}
                  onEditSection={openEditSection}
                  isFilteredEmpty={isFilteredEmpty}
                />
              ))}
          </>
        )}
      </div>

      <ConfirmAlertDialog
        open={deleteTarget != null}
        onOpenChange={(open) => {
          if (!open && !isDeletingRef.current) setDeleteTarget(null);
        }}
        title={t`Delete task`}
        description={deleteDescription}
        confirmLabel={t`Delete`}
        destructive
        onConfirm={() => {
          if (!isDeletingRef.current) void handleConfirm();
        }}
      />
    </>
  );
}
