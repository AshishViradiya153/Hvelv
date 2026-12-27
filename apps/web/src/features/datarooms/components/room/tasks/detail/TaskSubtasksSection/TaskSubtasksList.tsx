"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Checkbox } from "@hvelv/ui/components/checkbox";
import { GripVertical, MoreHorizontal } from "@hvelv/ui/components/icons";
import { Skeleton } from "@hvelv/ui/components/skeleton";
import {
  Sortable,
  SortableContent,
  SortableItem,
  SortableItemHandle,
  SortableOverlay,
} from "@hvelv/ui/components/sortable";
import { cn } from "@hvelv/ui/lib/utils";

import {
  DropdownSelect,
  type DropdownOption,
} from "@/components/common/forms/DropdownSelect";
import { InlineEditableText } from "@/components/common/InlineEditableText";
import type { BoardTaskStatus } from "@/features/datarooms/lib";
import type { BoardSubtaskRecord } from "@/lib/actions/board";

import {
  isSubtaskComplete,
  subtaskDragHandleClass,
  subtaskListClass,
  subtaskListContainerClass,
  subtaskRowClass,
} from "./subtaskShared";
import { TaskSubtaskRow } from "./TaskSubtaskRow";

interface TaskSubtasksListProps {
  subtasks: BoardSubtaskRecord[];
  isSectionDisabled: boolean;
  focusSubtaskId: string | null;
  statusOptions: DropdownOption[];
  isLoading?: boolean | undefined;
  onReorder: (move: { activeIndex: number; overIndex: number }) => void;
  onToggleComplete: (subtask: BoardSubtaskRecord) => void;
  onStatusChange: (subtaskId: string, status: BoardTaskStatus) => void;
  onTitleDraftChange: (subtaskId: string, title: string) => void;
  onTitleDiscardEdit: () => void;
  onTitleCommit: (subtaskId: string, title: string) => void;
  onDuplicate: (subtaskId: string) => void;
  onDelete: (subtaskId: string) => void;
}

const LOADING_ROW_COUNT = 3;

function LoadingSubtaskRow({ index }: { index: number }) {
  const { t } = useLingui();

  return (
    <SortableItem value={`loading-subtask-${index}`} asChild disabled>
      <li className={subtaskRowClass}>
        <SortableItemHandle asChild>
          <button
            type="button"
            disabled
            className={subtaskDragHandleClass}
            aria-label={t`Reorder subtask`}
          >
            <GripVertical className="size-3.5" aria-hidden />
          </button>
        </SortableItemHandle>
        <Checkbox disabled aria-label={t`Mark complete`} />
        <InlineEditableText
          value=""
          disabled
          placeholder={t`Subtask title`}
          emptyDisplay={<Skeleton className="h-4 w-32" aria-hidden />}
          className="min-w-0 flex-1"
          buttonClassName="w-full px-1 py-0.5 text-sm"
          textClassName="truncate"
          inputClassName="h-auto border-0 bg-transparent px-1 py-0.5 text-sm shadow-none focus-visible:ring-0"
          editIconVisibility="hover"
          editIconClassName="h-3 w-3"
          onCommit={() => undefined}
        />
        <DropdownSelect
          value={null}
          placeholder={t`Status`}
          options={[]}
          disabled
          onValueChange={() => undefined}
          showSearch={false}
          showChevron={false}
          contentAlign="end"
          menuLabel={t`Status`}
          triggerClassName="h-auto w-auto shrink-0 gap-0.5 border-0 px-1 py-0.5 shadow-none"
          renderTrigger={() => (
            <Skeleton className="h-5 w-14 rounded-md" aria-hidden />
          )}
        />
        <DropdownSelect
          value={null}
          placeholder={t`Subtask actions`}
          options={[]}
          disabled
          onValueChange={() => undefined}
          showSearch={false}
          showChevron={false}
          contentAlign="end"
          menuLabel={t`Actions`}
          triggerClassName="size-8 shrink-0 border-0 p-0 shadow-none"
          renderTrigger={() => (
            <MoreHorizontal className="size-4" aria-hidden />
          )}
        />
      </li>
    </SortableItem>
  );
}

function TaskSubtasksList({
  subtasks,
  isSectionDisabled,
  focusSubtaskId,
  statusOptions,
  isLoading = false,
  onReorder,
  onToggleComplete,
  onStatusChange,
  onTitleDraftChange,
  onTitleDiscardEdit,
  onTitleCommit,
  onDuplicate,
  onDelete,
}: TaskSubtasksListProps) {
  const { t } = useLingui();

  return (
    <Sortable
      value={subtasks}
      onMove={onReorder}
      getItemValue={(item) => item.id}
      orientation="vertical"
    >
      <SortableContent asChild>
        <div className={subtaskListContainerClass}>
          <ul
            className={subtaskListClass}
            aria-busy={isLoading || undefined}
            aria-label={isLoading ? t`Loading subtasks` : undefined}
          >
            {isLoading
              ? Array.from({ length: LOADING_ROW_COUNT }, (_, index) => (
                  <LoadingSubtaskRow key={`loading-${index}`} index={index} />
                ))
              : subtasks.map((subtask) => (
                  <TaskSubtaskRow
                    key={subtask.id}
                    subtask={subtask}
                    disabled={isSectionDisabled}
                    startTitleInEditMode={focusSubtaskId === subtask.id}
                    statusOptions={statusOptions}
                    onToggleComplete={onToggleComplete}
                    onStatusChange={onStatusChange}
                    onTitleDraftChange={onTitleDraftChange}
                    onTitleDiscardEdit={onTitleDiscardEdit}
                    onTitleCommit={onTitleCommit}
                    onDuplicate={onDuplicate}
                    onDelete={onDelete}
                  />
                ))}
          </ul>
        </div>
      </SortableContent>
      <SortableOverlay>
        {({ value }) => {
          const dragged = subtasks.find((item) => item.id === value);
          if (!dragged) return null;

          return (
            <div
              className={cn(
                subtaskRowClass,
                "bg-background border-border w-full rounded-md border shadow-lg",
              )}
            >
              <GripVertical className="text-muted-foreground size-3.5 shrink-0" />
              <span
                className={cn(
                  "line-clamp-1 min-w-0 flex-1 text-sm",
                  isSubtaskComplete(dragged.status) &&
                    "text-muted-foreground line-through",
                )}
              >
                {dragged.title}
              </span>
            </div>
          );
        }}
      </SortableOverlay>
    </Sortable>
  );
}

export interface TaskSubtasksContentProps extends Omit<
  TaskSubtasksListProps,
  "isLoading"
> {
  showLoading: boolean;
}

export function TaskSubtasksContent({
  showLoading,
  subtasks,
  ...listProps
}: TaskSubtasksContentProps) {
  if (!showLoading && subtasks.length === 0) {
    return (
      <p className="text-muted-foreground text-xs">
        <Trans>No subtasks yet.</Trans>
      </p>
    );
  }

  return (
    <TaskSubtasksList
      subtasks={subtasks}
      isLoading={showLoading}
      {...listProps}
    />
  );
}
