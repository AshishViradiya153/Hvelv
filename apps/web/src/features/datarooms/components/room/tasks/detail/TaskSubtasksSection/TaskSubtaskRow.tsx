"use client";

import { memo, useCallback, useMemo } from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { Checkbox } from "@hvelv/ui/components/checkbox";
import {
  Copy,
  GripVertical,
  MoreHorizontal,
  Trash2,
} from "@hvelv/ui/components/icons";
import { EditIcon } from "@hvelv/ui/components/icons/EditIcon";
import {
  SortableItem,
  SortableItemHandle,
} from "@hvelv/ui/components/sortable";
import { cn } from "@hvelv/ui/lib/utils";

import {
  DropdownSelect,
  type DropdownOption,
} from "@/components/common/forms/DropdownSelect";
import {
  BOARD_TASK_STATUS_COLORS,
  type BoardTaskStatus,
} from "@/features/datarooms/lib";
import { BOARD_ITEM_STATUSES } from "@/features/datarooms/schemas/board";
import type { BoardSubtaskRecord } from "@/lib/actions/board";

import { useCreateTaskSheet } from "../../manage/CreateTaskSheetProvider";
import { InlineSubtaskTitle } from "./InlineSubtaskTitle";
import {
  isSubtaskComplete,
  subtaskDragHandleClass,
  subtaskRowClass,
} from "./subtaskShared";

export interface TaskSubtaskRowProps {
  subtask: BoardSubtaskRecord;
  disabled?: boolean | undefined;
  startTitleInEditMode?: boolean | undefined;
  statusOptions: DropdownOption[];
  onToggleComplete: (subtask: BoardSubtaskRecord) => void;
  onStatusChange: (subtaskId: string, status: BoardTaskStatus) => void;
  onTitleDraftChange: (subtaskId: string, title: string) => void;
  onTitleDiscardEdit: () => void;
  onTitleCommit: (subtaskId: string, title: string) => void;
  onDuplicate: (subtaskId: string) => void;
  onDelete: (subtaskId: string) => void;
}

export const TaskSubtaskRow = memo(function TaskSubtaskRow({
  subtask,
  disabled,
  startTitleInEditMode,
  statusOptions,
  onToggleComplete,
  onStatusChange,
  onTitleDraftChange,
  onTitleDiscardEdit,
  onTitleCommit,
  onDuplicate,
  onDelete,
}: TaskSubtaskRowProps) {
  const { t } = useLingui();
  const { openTaskDetails } = useCreateTaskSheet();
  const openSubtaskInSheet = useCallback(() => {
    openTaskDetails(subtask.id);
  }, [openTaskDetails, subtask.id]);
  const isComplete = isSubtaskComplete(subtask.status);
  const subtaskStatus = subtask.status;

  const actionOptions = useMemo(
    () => [
      {
        value: "edit",
        label: t`Edit`,
        icon: <EditIcon className="h-4 w-4" />,
      },
      {
        value: "duplicate",
        label: t`Duplicate`,
        icon: <Copy className="h-4 w-4" />,
      },
      { type: "separator" as const, id: `${subtask.id}-separator` },
      {
        value: "delete",
        label: t`Delete`,
        icon: <Trash2 className="h-4 w-4" />,
        destructive: true,
        itemVariant: "destructive" as const,
      },
    ],
    [subtask.id, t],
  );

  return (
    <SortableItem value={subtask.id} asChild disabled={disabled}>
      <li className={subtaskRowClass}>
        <SortableItemHandle asChild>
          <button
            type="button"
            disabled={disabled}
            className={subtaskDragHandleClass}
            aria-label={t`Reorder subtask`}
          >
            <GripVertical className="size-3.5" aria-hidden />
          </button>
        </SortableItemHandle>

        <Checkbox
          checked={isComplete}
          disabled={disabled}
          onCheckedChange={() => onToggleComplete(subtask)}
          aria-label={isComplete ? t`Mark incomplete` : t`Mark complete`}
        />

        <InlineSubtaskTitle
          key={startTitleInEditMode ? `${subtask.id}-edit` : subtask.id}
          value={subtask.title}
          isComplete={isComplete}
          disabled={disabled}
          startInEditMode={startTitleInEditMode}
          rightAccessory={
            <div
              className={cn(
                "pointer-events-none",
                "opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100",
              )}
            >
              <div className="pointer-events-none rounded-sm px-1 py-0.5 backdrop-blur-sm">
                <button
                  type="button"
                  onClick={openSubtaskInSheet}
                  className="text-muted-foreground hover:text-foreground pointer-events-auto text-xs"
                >
                  <Trans>Details</Trans>
                </button>
              </div>
            </div>
          }
          onDraftChange={(title) => onTitleDraftChange(subtask.id, title)}
          onDiscardEdit={onTitleDiscardEdit}
          onCommit={(title) => onTitleCommit(subtask.id, title)}
        />

        <DropdownSelect
          value={subtaskStatus}
          placeholder={t`Status`}
          showSearch={false}
          showChevron={false}
          contentAlign="end"
          menuLabel={t`Status`}
          disabled={disabled}
          onTriggerClick={(e) => e.stopPropagation()}
          triggerClassName="h-auto w-auto shrink-0 gap-0.5 border-0 px-1 py-0.5 shadow-none data-[state=open]:bg-accent data-[state=open]:text-accent-foreground"
          options={statusOptions}
          onValueChange={(value) => {
            if (
              !value ||
              !(BOARD_ITEM_STATUSES as readonly string[]).includes(value)
            ) {
              return;
            }
            onStatusChange(subtask.id, value as BoardTaskStatus);
          }}
          renderTrigger={({ selected }) => (
            <span
              className={cn(
                "rounded-md px-2 py-0.5 text-xs font-medium",
                BOARD_TASK_STATUS_COLORS[subtaskStatus],
              )}
            >
              {selected?.label ?? t`Status`}
            </span>
          )}
        />

        <DropdownSelect
          value={null}
          placeholder={t`Subtask actions`}
          showSearch={false}
          showChevron={false}
          contentAlign="end"
          menuLabel={t`Actions`}
          disabled={disabled}
          preventMenuCloseAutoFocus
          triggerClassName="size-8 shrink-0 border-0 p-0 shadow-none data-[state=open]:bg-accent data-[state=open]:text-accent-foreground [&_svg]:!size-4"
          renderTrigger={() => (
            <MoreHorizontal className="size-4" aria-hidden />
          )}
          options={actionOptions}
          onValueChange={(action) => {
            if (action === "edit") openSubtaskInSheet();
            if (action === "duplicate") onDuplicate(subtask.id);
            if (action === "delete") onDelete(subtask.id);
          }}
        />
      </li>
    </SortableItem>
  );
});
