"use client";

import { useMemo } from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  CheckCircle2,
  Copy,
  History,
  MoreHorizontal,
  Trash2,
} from "@hvelv/ui/components/icons";
import {
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@hvelv/ui/components/sheet";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";

export interface CreateTaskSheetHeaderProps {
  isFormDisabled: boolean;
  hasPersistedTask: boolean;
  isBusy: boolean;
  isCompleting: boolean;
  status: string | undefined;
  isArchivedTask?: boolean | undefined;
  showActivity?: boolean | undefined;
  isActivityOpen?: boolean | undefined;
  isActivityDisabled?: boolean | undefined;
  activityDisabledTooltip?: string | undefined;
  onToggleActivity?: (() => void) | undefined;
  onCompleteTask: () => void;
  onDuplicate: () => void;
  onDeleteRequest: () => void;
}

export function CreateTaskSheetHeader({
  isFormDisabled,
  hasPersistedTask,
  isBusy,
  isCompleting,
  status,
  isArchivedTask = false,
  showActivity = false,
  isActivityOpen = false,
  isActivityDisabled = false,
  activityDisabledTooltip,
  onToggleActivity,
  onCompleteTask,
  onDuplicate,
  onDeleteRequest,
}: CreateTaskSheetHeaderProps) {
  const { t } = useLingui();

  const taskActionOptions = useMemo(
    () => [
      // Duplicating an archived task is blocked server-side; hide it.
      ...(isArchivedTask
        ? []
        : [
            {
              value: "duplicate",
              label: t`Duplicate`,
              icon: <Copy className="h-4 w-4" />,
            },
          ]),
      { type: "separator" as const, id: "task-actions-separator" },
      {
        value: "delete",
        label: t`Delete`,
        icon: <Trash2 className="h-4 w-4" />,
        destructive: true,
        itemVariant: "destructive" as const,
      },
    ],
    [isArchivedTask, t],
  );

  return (
    <SheetHeader className="flex flex-row items-center justify-between gap-4 pr-12">
      <div className="min-w-0 flex-1">
        <SheetTitle>
          <Trans>Task</Trans>
        </SheetTitle>
        <SheetDescription className="sr-only">
          <Trans>Edit task details</Trans>
        </SheetDescription>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {showActivity ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="aria-expanded:bg-accent aria-expanded:text-accent-foreground size-7 shrink-0"
            aria-label={t`Activity`}
            aria-expanded={isActivityOpen}
            aria-controls={isActivityOpen ? "task-activity-sidebar" : undefined}
            tooltip={t`Activity`}
            disabledTooltip={
              activityDisabledTooltip ?? t`Save the task to see its activity`
            }
            disabled={isActivityDisabled}
            onClick={onToggleActivity}
            icon={<History className="size-3.5" />}
          />
        ) : null}

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 gap-1 text-xs [&_svg:not([class*='size-'])]:size-3.5!"
          disabled={
            isFormDisabled ||
            !hasPersistedTask ||
            isBusy ||
            isCompleting ||
            status === "COMPLETE"
          }
          loading={isCompleting}
          onClick={onCompleteTask}
          icon={<CheckCircle2 className="size-3.5" />}
          text={t`Complete`}
        />

        <DropdownSelect
          value={null}
          placeholder={t`Task actions`}
          showSearch={false}
          showChevron={false}
          contentAlign="end"
          menuLabel={t`Actions`}
          disabled={isFormDisabled || !hasPersistedTask || isBusy}
          triggerClassName="!h-7 !w-7 shrink-0 !p-0 gap-0 border-0 shadow-none data-[state=open]:bg-accent data-[state=open]:text-accent-foreground [&_svg]:!size-3.5"
          renderTrigger={() => (
            <MoreHorizontal className="size-3.5" aria-hidden />
          )}
          options={taskActionOptions}
          onValueChange={(value) => {
            if (!value) return;
            if (value === "duplicate") onDuplicate();
            if (value === "delete") onDeleteRequest();
          }}
        />
      </div>
    </SheetHeader>
  );
}
