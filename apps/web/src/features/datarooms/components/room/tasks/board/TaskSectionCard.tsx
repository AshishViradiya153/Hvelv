"use client";

import { useCallback, useRef, useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { Button } from "@hvelv/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@hvelv/ui/components/dropdownMenu";
import { Hitbox } from "@hvelv/ui/components/hitbox";
import {
  ChevronDown,
  ChevronRight,
  ListTodo,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from "@hvelv/ui/components/icons";

import { ConfirmAlertDialog } from "@/components/common/ConfirmAlertDialog";
import { TableEmptyState } from "@/components/common/tableEmptyState";
import { TableRowsFallback } from "@/components/common/tableRowsFallback";
import type {
  Task,
  TaskBoxFilter,
  TaskRequestAttention,
  TaskSectionSummary,
} from "@/features/datarooms/lib";
import { deleteBoardSection } from "@/lib/actions/board";

import { TasksTable } from "./TasksTable";

interface TaskSectionCardBaseProps {
  taskCount: number;
  organizationSlug: string;
  organizationId: string;
  dataRoomId: string;
  taskFilter: TaskBoxFilter;
  attention?: TaskRequestAttention | null | undefined;
  readOnly?: boolean | undefined;
  onOpenTask: (taskId: string) => void;
  onDeleteTask: (task: Task) => void;
  onTasksMutate: () => void;
  onAddTask: (sectionId?: string | null) => void;
  onEditSection?: ((section: TaskSectionSummary) => void) | undefined;
  isFilteredEmpty?: boolean | undefined;
  isLoading?: boolean | undefined;
}

type TaskSectionCardProps = TaskSectionCardBaseProps &
  (
    | { variant: "ungrouped"; section?: never }
    | { variant: "section"; section: TaskSectionSummary }
  );

export function TaskSectionCard({
  variant,
  section,
  taskCount,
  organizationSlug,
  organizationId,
  dataRoomId,
  taskFilter,
  attention = null,
  readOnly = false,
  onOpenTask,
  onDeleteTask,
  onTasksMutate,
  onAddTask,
  onEditSection,
  isFilteredEmpty = false,
  isLoading = false,
}: TaskSectionCardProps) {
  const { t } = useLingui();
  const [isOpen, setIsOpen] = useState(true);
  const [showDeleteSection, setShowDeleteSection] = useState(false);
  const isDeletingRef = useRef(false);

  const isUngrouped = variant === "ungrouped";
  const isArchivedView = taskFilter === "archived";
  const sectionId = section?.id;
  const tableId = variant === "ungrouped" ? "ungrouped" : section.id;
  const title = variant === "ungrouped" ? t`General` : section.name;
  const collapseLabel = isOpen ? t`Collapse section` : t`Expand section`;

  const handleDelete = useCallback(async () => {
    if (!section) return;

    isDeletingRef.current = true;
    try {
      const result = await deleteBoardSection({
        sectionId: section.id,
        dataRoomId,
        organizationId,
      });

      if (!result.success) {
        toast.error(t`Failed to delete section`, {
          description: result.error || t`An error occurred`,
        });
        return;
      }

      toast.success(t`Section deleted`);
      setShowDeleteSection(false);
      onTasksMutate();
    } catch {
      toast.error(t`Failed to delete section`);
    } finally {
      isDeletingRef.current = false;
    }
  }, [dataRoomId, onTasksMutate, organizationId, section, t]);

  return (
    <section
      className="flex min-h-0 w-full flex-col gap-3"
      aria-busy={isLoading || undefined}
    >
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Hitbox size="sm" radius="full">
              <button
                type="button"
                onClick={() => setIsOpen((open) => !open)}
                disabled={isLoading}
                className="text-muted-foreground hover:text-foreground hover:bg-muted/60 inline-flex size-7 items-center justify-center rounded-full transition-colors"
                aria-expanded={isOpen}
                aria-label={collapseLabel}
              >
                {isOpen ? (
                  <ChevronDown className="size-3.5" aria-hidden />
                ) : (
                  <ChevronRight className="size-3.5" aria-hidden />
                )}
              </button>
            </Hitbox>
            <h3 className="text-foreground min-w-0">
              {title}
              <span className="text-muted-foreground font-normal">
                {" "}
                ({taskCount})
              </span>
            </h3>
          </div>
          {!readOnly && !isArchivedView ? (
            <div className="flex shrink-0 items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                className="h-7 gap-1 text-xs has-[>svg]:px-2"
                onClick={() => onAddTask(isUngrouped ? null : sectionId)}
                disabled={isLoading}
                text={t`Add task`}
                icon={<Plus className="size-3.5" />}
              />
              {!isUngrouped ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      size="icon"
                      className="size-7"
                      aria-label={t`Section options`}
                      tooltip={t`Section options`}
                      disabled={isLoading}
                      icon={<MoreHorizontal className="size-3.5" />}
                    />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => onEditSection?.(section)}>
                      <Pencil className="mr-2 h-4 w-4" />
                      <Trans>Edit section</Trans>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onClick={() => setShowDeleteSection(true)}
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      <Trans>Delete section</Trans>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}
            </div>
          ) : null}
        </div>
        {isOpen && !isUngrouped && section.description ? (
          <p className="text-muted-foreground pl-9 text-sm">
            {section.description}
          </p>
        ) : null}
      </div>

      {isLoading ? (
        <TableRowsFallback columnCount={8} rowCount={8} />
      ) : isOpen && taskCount > 0 ? (
        <TasksTable
          tableId={tableId}
          unsectioned={isUngrouped}
          sectionId={isUngrouped ? undefined : sectionId}
          organizationSlug={organizationSlug}
          organizationId={organizationId}
          dataRoomId={dataRoomId}
          taskFilter={taskFilter}
          attention={attention}
          readOnly={readOnly}
          onOpenTask={onOpenTask}
          onDeleteTask={onDeleteTask}
          onTasksMutate={onTasksMutate}
        />
      ) : isOpen ? (
        isFilteredEmpty ? (
          <TableEmptyState
            icon={ListTodo}
            title={<Trans>No tasks match your filters</Trans>}
            description={<Trans>Try adjusting your search or filters.</Trans>}
          />
        ) : (
          <div className="py-8 text-center">
            <p className="text-foreground text-sm font-medium">
              <Trans>No tasks in this section yet</Trans>
            </p>
            {!readOnly && !isArchivedView ? (
              <Button
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => onAddTask(isUngrouped ? null : sectionId)}
                text={t`Add task`}
                icon={<Plus className="h-4 w-4" />}
              />
            ) : null}
          </div>
        )
      ) : null}

      {!isUngrouped ? (
        <ConfirmAlertDialog
          open={showDeleteSection}
          onOpenChange={(open) => {
            if (!open && !isDeletingRef.current) setShowDeleteSection(false);
          }}
          title={t`Delete section`}
          description={t`Delete "${title}"? Tasks in this section will move to General.`}
          confirmLabel={t`Delete`}
          destructive
          onConfirm={() => {
            if (!isDeletingRef.current) void handleDelete();
          }}
        />
      ) : null}
    </section>
  );
}
