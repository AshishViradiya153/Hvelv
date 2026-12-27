"use client";

import { useLingui } from "@lingui/react/macro";
import type { Control } from "react-hook-form";

import {
  FormControl,
  FormField,
  FormItem,
  FormMessage,
} from "@hvelv/ui/components/form";
import { cn } from "@hvelv/ui/lib/utils";

import { InlineEditableText } from "@/components/common/InlineEditableText";
import type { TaskValues } from "@/features/datarooms/components/room/tasks/manage/CreateTaskSheet.schema";
import type { TaskPatch } from "@/features/datarooms/components/room/tasks/manage/useLazyTaskPersist";

export interface TaskTitleFieldProps {
  control: Control<TaskValues>;
  isFormDisabled: boolean;
  isEditingTitle: boolean;
  setIsEditingTitle: (editing: boolean) => void;
  hasPersistedTask: boolean;
  parentTask: { id: string; title: string } | null;
  openTaskDetails: (taskId: string) => void;
  scheduleTextSave: (patch: Pick<TaskPatch, "title" | "description">) => void;
  cancelPendingTextPersist: () => void;
  saveTitle: (title: string) => void;
}

export function TaskTitleField({
  control,
  isFormDisabled,
  isEditingTitle,
  setIsEditingTitle,
  hasPersistedTask,
  parentTask,
  openTaskDetails,
  scheduleTextSave,
  cancelPendingTextPersist,
  saveTitle,
}: TaskTitleFieldProps) {
  const { t } = useLingui();

  return (
    <FormField
      control={control}
      name="title"
      render={({ field }) => (
        <FormItem>
          {parentTask ? (
            <button
              type="button"
              onClick={() => openTaskDetails(parentTask.id)}
              className={cn(
                "text-muted-foreground inline-flex max-w-full items-center truncate text-sm font-medium",
                "underline underline-offset-4",
                "hover:text-foreground",
                "focus-visible:ring-ring focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none",
              )}
            >
              {parentTask.title}
            </button>
          ) : null}
          <FormControl>
            <InlineEditableText
              value={field.value}
              disabled={isFormDisabled}
              editing={isEditingTitle && !isFormDisabled}
              onEditingChange={setIsEditingTitle}
              placeholder={t`e.g., Upload Q4 financials`}
              emptyDisplay={<span>{t`e.g., Upload Q4 financials`}</span>}
              emptyCommitValue={hasPersistedTask ? t`Untitled task` : undefined}
              ariaLabel={t`Title`}
              className="w-full"
              buttonClassName="w-full px-3 py-2 text-sm"
              inputClassName="w-full"
              onChange={(value) => {
                field.onChange(value);
                if (value.trim()) {
                  scheduleTextSave({ title: value });
                }
              }}
              onCommit={(value) => {
                field.onChange(value);
                cancelPendingTextPersist();
                saveTitle(value);
              }}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
