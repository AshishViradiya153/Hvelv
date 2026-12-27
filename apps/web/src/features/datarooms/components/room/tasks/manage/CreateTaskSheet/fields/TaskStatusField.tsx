"use client";

import { Trans, useLingui } from "@lingui/react/macro";
import type { Control } from "react-hook-form";

import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { cn } from "@hvelv/ui/lib/utils";

import {
  DropdownSelect,
  type DropdownOption,
} from "@/components/common/forms/DropdownSelect";
import type { TaskValues } from "@/features/datarooms/components/room/tasks/manage/CreateTaskSheet.schema";
import {
  BOARD_TASK_STATUS_COLORS,
  type BoardTaskStatus,
} from "@/features/datarooms/lib";
import { BOARD_ITEM_STATUSES } from "@/features/datarooms/schemas/board";

export interface TaskStatusFieldProps {
  control: Control<TaskValues>;
  isFormDisabled: boolean;
  statusOptions: DropdownOption[];
  saveStatus: (status: BoardTaskStatus) => void;
}

export function TaskStatusField({
  control,
  isFormDisabled,
  statusOptions,
  saveStatus,
}: TaskStatusFieldProps) {
  const { t } = useLingui();

  return (
    <FormField
      control={control}
      name="status"
      render={({ field }) => (
        <div className="grid items-start gap-2 sm:grid-cols-[160px_1fr] sm:gap-4">
          <FormLabel className="pt-2">
            <Trans>Status</Trans>
          </FormLabel>
          <FormItem>
            <FormControl>
              <DropdownSelect
                value={field.value}
                placeholder={t`Status`}
                showSearch={false}
                showChevron={false}
                contentAlign="start"
                menuLabel={t`Status`}
                disabled={isFormDisabled}
                options={statusOptions}
                onValueChange={(value) => {
                  if (
                    !value ||
                    !(BOARD_ITEM_STATUSES as readonly string[]).includes(value)
                  ) {
                    return;
                  }
                  field.onChange(value);
                  saveStatus(value as BoardTaskStatus);
                }}
                triggerClassName="h-auto w-fit shrink-0 justify-start gap-0.5 border-0 px-0 py-0 shadow-none data-[state=open]:bg-accent data-[state=open]:text-accent-foreground"
                renderTrigger={({ selected }) => (
                  <span
                    className={cn(
                      "rounded-md px-2 py-0.5 text-xs font-medium",
                      BOARD_TASK_STATUS_COLORS[field.value],
                    )}
                  >
                    {selected?.label ?? t`Status`}
                  </span>
                )}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        </div>
      )}
    />
  );
}
