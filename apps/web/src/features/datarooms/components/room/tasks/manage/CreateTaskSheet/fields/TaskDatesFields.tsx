"use client";

import { Trans, useLingui } from "@lingui/react/macro";
import type { Control } from "react-hook-form";

import { Label } from "@hvelv/ui/components/label";

import { DateField } from "@/components/common/forms/DateField";
import type { TaskValues } from "@/features/datarooms/components/room/tasks/manage/CreateTaskSheet.schema";
import {
  showTaskDueAsOverdue,
  type BoardTaskStatus,
} from "@/features/datarooms/lib";
import type { BoardItemRequestStatus } from "@/features/datarooms/schemas/board";

export interface TaskDatesFieldsProps {
  control: Control<TaskValues>;
  isFormDisabled: boolean;
  startAt: string | undefined;
  dueAt: string | undefined;
  status: BoardTaskStatus;
  requestStatus: BoardItemRequestStatus | null;
  saveStartAt: (startAt: string | null) => void;
  saveDueAt: (dueAt: string | null) => void;
}

export function TaskDatesFields({
  control,
  isFormDisabled,
  startAt,
  dueAt,
  status,
  requestStatus,
  saveStartAt,
  saveDueAt,
}: TaskDatesFieldsProps) {
  const { t } = useLingui();
  const dueOverdue = showTaskDueAsOverdue({
    dueAt: dueAt ?? null,
    status,
    requestStatus,
  });

  return (
    <>
      <div className="grid items-start gap-2 sm:grid-cols-[160px_1fr] sm:gap-4">
        <Label className="pt-2">
          <Trans>Start date</Trans>
        </Label>
        <DateField
          control={control}
          name="startAt"
          hideLabel
          disabled={isFormDisabled}
          maxDate={dueAt ? new Date(dueAt) : undefined}
          maxDateError={t`Due date must be on or after the start date`}
          onSaved={(iso) => saveStartAt(iso ?? null)}
        />
      </div>

      <div className="grid items-start gap-2 sm:grid-cols-[160px_1fr] sm:gap-4">
        <Label className="pt-2">
          <Trans>Due date</Trans>
        </Label>
        <div className="flex flex-col gap-1">
          <DateField
            control={control}
            name="dueAt"
            hideLabel
            disabled={isFormDisabled}
            minDate={startAt ? new Date(startAt) : undefined}
            minDateError={t`Due date must be on or after the start date`}
            onSaved={(iso) => saveDueAt(iso ?? null)}
          />
          {dueOverdue ? (
            <p className="text-destructive text-xs">
              <Trans>Overdue</Trans>
            </p>
          ) : null}
        </div>
      </div>
    </>
  );
}
