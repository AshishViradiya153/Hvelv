"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Plus } from "@hvelv/ui/components/icons";

import { ConfirmAlertDialog } from "@/components/common/ConfirmAlertDialog";

import { TaskSubtasksContent } from "./TaskSubtasksList";
import { useTaskSubtasksSection } from "./useTaskSubtasksSection";

interface TaskSubtasksSectionProps {
  parentTaskId: string | null;
  dataRoomId: string;
  organizationId: string;
  organizationSlug: string;
  disabled?: boolean | undefined;
  hideHeader?: boolean | undefined;
  onTasksMutate?: (() => void) | undefined;
}

export function TaskSubtasksSection({
  parentTaskId,
  dataRoomId,
  organizationId,
  organizationSlug,
  disabled = false,
  hideHeader = false,
  onTasksMutate,
}: TaskSubtasksSectionProps) {
  const { t } = useLingui();

  const subtasks = useTaskSubtasksSection({
    parentTaskId,
    dataRoomId,
    organizationId,
    organizationSlug,
    disabled,
    onTasksMutate,
  });

  return (
    <>
      <ConfirmAlertDialog
        open={subtasks.deleteTargetId !== null}
        onOpenChange={(open) => {
          if (!open) subtasks.setDeleteTargetId(null);
        }}
        title={t`Delete subtask?`}
        description={t`This subtask will be permanently deleted.`}
        onConfirm={() => void subtasks.handleDelete()}
        confirmLabel={t`Delete`}
        destructive
      />

      <div className="space-y-2">
        {!hideHeader ? (
          <h3 className="text-sm font-medium">
            <Trans>Subtasks</Trans>
          </h3>
        ) : null}

        <TaskSubtasksContent
          showLoading={subtasks.showLoading}
          subtasks={subtasks.visibleSubtasks}
          isSectionDisabled={subtasks.isSectionDisabled}
          focusSubtaskId={subtasks.focusSubtaskId}
          statusOptions={subtasks.statusOptions}
          onReorder={(move) => void subtasks.handleReorder(move)}
          onToggleComplete={(subtask) =>
            void subtasks.handleToggleComplete(subtask)
          }
          onStatusChange={(subtaskId, status) =>
            void subtasks.handleStatusChange(subtaskId, status)
          }
          onTitleDraftChange={subtasks.handleTitleDraftChange}
          onTitleDiscardEdit={subtasks.handleTitleDiscardEdit}
          onTitleCommit={subtasks.handleTitleCommit}
          onDuplicate={(subtaskId) => void subtasks.handleDuplicate(subtaskId)}
          onDelete={subtasks.handleDeleteRequest}
        />

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 gap-1 text-xs [&_svg:not([class*='size-'])]:size-3.5!"
          disabled={subtasks.isSectionDisabled || subtasks.isAdding}
          loading={subtasks.isAdding}
          onClick={() => void subtasks.handleAddSubtask()}
          icon={<Plus className="size-3.5" />}
          text={t`Add subtask`}
        />
      </div>
    </>
  );
}
