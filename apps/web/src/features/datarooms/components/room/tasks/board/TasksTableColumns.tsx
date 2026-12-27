"use client";

import { useCallback, useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { type TrMsg } from "@hvelv/shared/lib/i18n/msgTr";
import { Badge } from "@hvelv/ui/components/badge";
import { Checkbox } from "@hvelv/ui/components/checkbox";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { GripVertical, MessageSquare } from "@hvelv/ui/components/icons";
import { SortableItemHandle } from "@hvelv/ui/components/sortable";
import { cn } from "@hvelv/ui/lib/utils";
import { type ColumnDef } from "@hvelv/ui/types/dataTable";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { RowActionsMenu } from "@/components/common/forms/RowActionsMenu";
import { TaskAssigneesCell } from "@/features/datarooms/components/room/tasks/detail/TaskAssigneesCell";
import { taskRowActions } from "@/features/datarooms/components/room/tasks/manage/taskRowActions.tsx";
import {
  getTasksColumnId,
  showTaskDueAsOverdue,
  type Task,
} from "@/features/datarooms/lib";
import { type BoardItemStatus } from "@/features/datarooms/schemas/board";
import {
  firmClosed,
  requestStatusLabel,
  requestStatusVariant,
} from "@/features/datarooms/schemas/requests";

import { ActionTableCell } from "../manage/task-actions/cell";

export function useTasksTableColumns({
  tableId,
  organizationSlug,
  organizationId,
  dataRoomId,
  readOnly,
  isArchivedView,
  canReorder,
  titleColumnId,
  statusLabelByValue,
  onOpenTask,
  onDeleteTask,
  handleDuplicate,
  handleArchive,
  handleRestore,
  handleToggleComplete,
}: {
  tableId: string;
  organizationSlug: string;
  organizationId: string;
  dataRoomId: string;
  readOnly: boolean;
  isArchivedView: boolean;
  canReorder: boolean;
  titleColumnId: string;
  statusLabelByValue: Map<BoardItemStatus, string>;
  onOpenTask: (taskId: string) => void;
  onDeleteTask: (task: Task) => void;
  handleDuplicate: (task: Task) => Promise<void>;
  handleArchive: (task: Task) => Promise<void>;
  handleRestore: (task: Task) => Promise<void>;
  handleToggleComplete: (task: Task) => Promise<void>;
}): ColumnDef<Task>[] {
  const { t, i18n } = useLingui();
  const translate = useCallback<TrMsg>(
    (descriptor) => i18n._(descriptor),
    [i18n],
  );

  return useMemo<ColumnDef<Task>[]>(
    () => [
      ...(canReorder
        ? [
            {
              id: "drag",
              size: 36,
              minSize: 36,
              maxSize: 36,
              header: () => <span className="sr-only">{t`Reorder`}</span>,
              cell: () => (
                <div className="flex w-full justify-center">
                  <SortableItemHandle
                    type="button"
                    className="text-muted-foreground hover:text-foreground flex size-7 cursor-grab touch-none items-center justify-center rounded-md active:cursor-grabbing"
                    aria-label={t`Drag to reorder`}
                  >
                    <GripVertical className="size-4" aria-hidden />
                  </SortableItemHandle>
                </div>
              ),
              enableSorting: false,
              enableHiding: false,
            } as ColumnDef<Task>,
          ]
        : []),
      {
        id: "complete",
        size: 44,
        minSize: 44,
        maxSize: 44,
        meta: { align: "center" },
        header: () => <span className="sr-only">{t`Complete`}</span>,
        cell: ({ row }) => {
          const task = row.original;
          const isComplete = task.status === "COMPLETE";
          // Archived tasks are immutable; the restore menu is the only action.
          if (isArchivedView) return null;
          return (
            <Checkbox
              checked={isComplete}
              onCheckedChange={() => {
                if (readOnly) return;
                void handleToggleComplete(task);
              }}
              disabled={readOnly}
              aria-label={isComplete ? t`Mark incomplete` : t`Mark complete`}
            />
          );
        },
        enableSorting: false,
        enableHiding: false,
      },
      {
        id: titleColumnId,
        accessorKey: "title",
        size: 220,
        minSize: 160,
        maxSize: 480,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Title`} />
        ),
        cell: ({ row }) => {
          const isComplete = row.original.status === "COMPLETE";
          const isUploadRequest = row.original.action?.type === "FILE_UPLOAD";
          const requestStatus = row.original.requestStatus;
          const requestClosed = isUploadRequest && firmClosed(requestStatus);
          return (
            <div className="flex min-w-0 flex-col gap-1">
              <button
                type="button"
                onClick={() => onOpenTask(row.original.id)}
                className={cn(
                  "text-foreground hover:text-foreground w-full text-left text-sm leading-snug font-medium wrap-break-word whitespace-normal underline-offset-3 hover:underline hover:decoration-dotted",
                  (isComplete || requestClosed) &&
                    "text-muted-foreground line-through",
                )}
              >
                {row.original.title}
              </button>
              {isUploadRequest && requestStatus ? (
                <Badge
                  variant={requestStatusVariant(requestStatus)}
                  size="xs"
                  className="w-fit"
                >
                  {requestStatusLabel(requestStatus, translate)}
                </Badge>
              ) : null}
            </div>
          );
        },
        enableSorting: true,
        enableColumnFilter: true,
        meta: {
          label: t`Title`,
          variant: "text" as const,
          placeholder: t`Search tasks...`,
          cellClassName: "whitespace-normal",
        },
      },
      {
        id: getTasksColumnId("comments", tableId),
        accessorKey: "commentCount",
        header: ({ column }) => (
          <div className="flex w-full justify-center">
            <TableColumnHeader column={column} label={t`Comments`} />
          </div>
        ),
        cell: ({ row }) => {
          const count = row.original.commentCount;
          return (
            <div className="flex w-full justify-center">
              <div className="text-muted-foreground flex items-center gap-1.5 text-sm tabular-nums">
                <MessageSquare className="size-3.5 shrink-0" aria-hidden />
                <span>{count}</span>
              </div>
            </div>
          );
        },
        enableSorting: true,
        meta: { label: t`Comments` },
      },
      {
        id: getTasksColumnId("assignees", tableId),
        accessorFn: (row) => row.assignees.map((a) => a.userId).join(","),
        size: 180,
        minSize: 150,
        maxSize: 220,
        header: ({ column }) => (
          <div className="flex w-full justify-center">
            <TableColumnHeader column={column} label={t`Assignees`} />
          </div>
        ),
        cell: ({ row }) => (
          <TaskAssigneesCell assignees={row.original.assignees} />
        ),
        enableSorting: true,
        meta: { label: t`Assignees` },
      },
      {
        id: getTasksColumnId("status", tableId),
        accessorKey: "status",
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Status`} />
        ),
        cell: ({ row }) => {
          const status = row.original.status;
          return (
            <Badge
              variant="secondary"
              className={cn(
                "font-normal",
                status === "OPEN"
                  ? "bg-info/10 text-info"
                  : status === "IN_PROGRESS"
                    ? "bg-warning/10 text-warning"
                    : status === "COMPLETE"
                      ? "bg-success/10 text-success"
                      : "bg-muted text-muted-foreground",
              )}
            >
              {statusLabelByValue.get(status) ?? status}
            </Badge>
          );
        },
        enableSorting: true,
        meta: { label: t`Status`, align: "center" },
      },
      {
        id: getTasksColumnId("startAt", tableId),
        accessorKey: "startAt",
        header: ({ column }) => (
          <div className="flex w-full justify-center">
            <TableColumnHeader column={column} label={t`Start date`} />
          </div>
        ),
        cell: ({ row }) => {
          const startAt = row.original.startAt;
          if (!startAt) {
            return (
              <div className="text-muted-foreground flex w-full justify-center text-sm">
                -
              </div>
            );
          }
          return (
            <div className="flex w-full justify-center">
              <FormattedDateTime
                date={startAt}
                showTimeZoneAbbreviation={false}
                className="text-sm"
              />
            </div>
          );
        },
        enableSorting: true,
        meta: { label: t`Start date` },
      },
      {
        id: getTasksColumnId("dueAt", tableId),
        accessorKey: "dueAt",
        header: ({ column }) => (
          <div className="flex w-full justify-center">
            <TableColumnHeader column={column} label={t`Due date`} />
          </div>
        ),
        cell: ({ row }) => {
          const dueAt = row.original.dueAt;
          if (!dueAt) {
            return (
              <div className="text-muted-foreground flex w-full justify-center text-sm">
                -
              </div>
            );
          }
          const overdue = showTaskDueAsOverdue(row.original);
          return (
            <div className="flex w-full justify-center">
              <FormattedDateTime
                date={dueAt}
                showTimeZoneAbbreviation={false}
                className={cn(
                  "text-sm",
                  overdue ? "text-destructive font-medium" : undefined,
                )}
              />
            </div>
          );
        },
        enableSorting: true,
        meta: { label: t`Due date` },
      },
      {
        id: getTasksColumnId("action", tableId),
        size: 200,
        minSize: 140,
        maxSize: 280,
        header: ({ column }) => (
          <div className="flex w-full justify-center">
            <TableColumnHeader column={column} label={t`Action`} />
          </div>
        ),
        cell: ({ row }) => (
          <ActionTableCell
            action={row.original.action}
            taskStatus={row.original.status}
            organizationSlug={organizationSlug}
            dataRoomId={dataRoomId}
            organizationId={organizationId}
            readOnly={readOnly || isArchivedView}
          />
        ),
        enableSorting: false,
        meta: { label: t`Action` },
      },
      {
        id: "actions",
        meta: { align: "right" },
        size: 60,
        minSize: 60,
        maxSize: 60,
        header: () => <span className="sr-only">{t`Actions`}</span>,
        cell: ({ row }) => {
          const task = row.original;
          if (readOnly) return null;
          return (
            <div className="flex w-full items-center justify-end">
              <RowActionsMenu
                options={taskRowActions({
                  translate,
                  archivedView: isArchivedView,
                })}
                onAction={(action) => {
                  if (!action) return;
                  switch (action) {
                    case "open":
                      onOpenTask(task.id);
                      break;
                    case "duplicate":
                      void handleDuplicate(task);
                      break;
                    case "archive":
                      void handleArchive(task);
                      break;
                    case "restore":
                      void handleRestore(task);
                      break;
                    case "delete":
                      onDeleteTask(task);
                      break;
                    default:
                      break;
                  }
                }}
              />
            </div>
          );
        },
        enableSorting: false,
        enableHiding: false,
      },
    ],
    [
      canReorder,
      handleArchive,
      handleDuplicate,
      handleRestore,
      handleToggleComplete,
      isArchivedView,
      onDeleteTask,
      dataRoomId,
      onOpenTask,
      organizationId,
      organizationSlug,
      readOnly,
      statusLabelByValue,
      tableId,
      titleColumnId,
      translate,
      t,
    ],
  );
}
