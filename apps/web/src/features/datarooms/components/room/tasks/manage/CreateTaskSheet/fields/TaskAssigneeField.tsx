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
import {
  TagMultiSelect,
  type TagOption,
} from "@hvelv/ui/components/tagMultiSelect";

import type { TaskValues } from "@/features/datarooms/components/room/tasks/manage/CreateTaskSheet.schema";

export interface TaskAssigneeFieldProps {
  control: Control<TaskValues>;
  isFormDisabled: boolean;
  assigneeOptions: TagOption[];
  saveAssignees: (assigneeIds: string[]) => void;
}

export function TaskAssigneeField({
  control,
  isFormDisabled,
  assigneeOptions,
  saveAssignees,
}: TaskAssigneeFieldProps) {
  const { t } = useLingui();

  return (
    <FormField
      control={control}
      name="assigneeIds"
      render={({ field }) => (
        <div className="grid items-start gap-2 sm:grid-cols-[160px_1fr] sm:gap-4">
          <FormLabel className="pt-2">
            <Trans>Assignees</Trans>
          </FormLabel>
          <FormItem>
            <FormControl>
              <TagMultiSelect
                options={assigneeOptions}
                value={field.value}
                onValueChange={(value) => {
                  field.onChange(value);
                  saveAssignees(value);
                }}
                placeholder={t`Assign people`}
                searchPlaceholder={t`Search by name or email`}
                showColor={false}
                disabled={isFormDisabled}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        </div>
      )}
    />
  );
}
