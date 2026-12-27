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
  DropdownSelect,
  type DropdownOption,
} from "@/components/common/forms/DropdownSelect";
import type { TaskValues } from "@/features/datarooms/components/room/tasks/manage/CreateTaskSheet.schema";

export interface TaskSectionFieldProps {
  control: Control<TaskValues>;
  isFormDisabled: boolean;
  sectionSelectOptions: DropdownOption[];
  saveSectionId: (sectionFormValue: string) => void;
}

export function TaskSectionField({
  control,
  isFormDisabled,
  sectionSelectOptions,
  saveSectionId,
}: TaskSectionFieldProps) {
  const { t } = useLingui();

  return (
    <FormField
      control={control}
      name="sectionId"
      render={({ field }) => (
        <div className="grid items-start gap-2 sm:grid-cols-[160px_1fr] sm:gap-4">
          <div className="flex items-center gap-1.5 pt-2">
            <FormLabel className="mb-0">
              <Trans>Section</Trans>
            </FormLabel>
          </div>
          <FormItem>
            <FormControl>
              <DropdownSelect
                value={field.value}
                placeholder={t`No section`}
                disabled={isFormDisabled}
                options={sectionSelectOptions}
                showSearch={sectionSelectOptions.length > 6}
                showChevron
                contentAlign="start"
                menuLabel={t`Section`}
                onValueChange={(value) => {
                  if (!value) return;
                  field.onChange(value);
                  saveSectionId(value);
                }}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        </div>
      )}
    />
  );
}
