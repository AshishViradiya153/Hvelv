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
import { TextareaAutosize } from "@hvelv/ui/components/textareaAutosize";

import type { TaskValues } from "@/features/datarooms/components/room/tasks/manage/CreateTaskSheet.schema";
import type { TaskPatch } from "@/features/datarooms/components/room/tasks/manage/useLazyTaskPersist";

export interface Props {
  control: Control<TaskValues>;
  isFormDisabled: boolean;
  scheduleTextSave: (patch: Pick<TaskPatch, "title" | "description">) => void;
  cancelPendingTextPersist: () => void;
  saveDescription: (description: string) => void;
}

export function TaskDescriptionField({
  control,
  isFormDisabled,
  scheduleTextSave,
  cancelPendingTextPersist,
  saveDescription,
}: Props) {
  const { t } = useLingui();

  return (
    <FormField
      control={control}
      name="description"
      render={({ field }) => (
        <FormItem>
          <FormLabel>
            <Trans>Description</Trans>
          </FormLabel>
          <FormControl>
            <TextareaAutosize
              placeholder={t`What to upload, format, and why, shown to viewers when this section is on a link`}
              disabled={isFormDisabled}
              minRows={2}
              {...field}
              onChange={(e) => {
                field.onChange(e);
                scheduleTextSave({
                  description: e.target.value,
                });
              }}
              onBlur={(e) => {
                field.onBlur();
                cancelPendingTextPersist();
                saveDescription(e.target.value);
              }}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
