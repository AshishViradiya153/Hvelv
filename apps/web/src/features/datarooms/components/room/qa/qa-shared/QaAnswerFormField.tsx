"use client";

import { Trans } from "@lingui/react/macro";
import { type Control, type FieldValues, type Path } from "react-hook-form";

import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { TextareaAutosize } from "@hvelv/ui/components/textareaAutosize";

import { MAX_ANSWER_LENGTH } from "../qaValidation";

interface QaAnswerFormFieldProps<T extends FieldValues & { answer: string }> {
  control: Control<T>;
  answerLength: number;
  minRows?: number | undefined;
  placeholder: string;
  isSubmitting?: boolean | undefined;
}

export function QaAnswerFormField<T extends FieldValues & { answer: string }>({
  control,
  answerLength,
  minRows = 3,
  placeholder,
  isSubmitting,
}: QaAnswerFormFieldProps<T>) {
  return (
    <FormField
      control={control}
      name={"answer" as Path<T>}
      render={({ field }) => (
        <FormItem>
          <div className="flex items-center justify-between">
            <FormLabel>
              <Trans>Answer</Trans>
            </FormLabel>
            <span className="text-muted-foreground text-xs">
              {answerLength} / {MAX_ANSWER_LENGTH}
            </span>
          </div>
          <FormControl>
            <TextareaAutosize
              placeholder={placeholder}
              minRows={minRows}
              maxRows={15}
              maxLength={MAX_ANSWER_LENGTH}
              disabled={isSubmitting}
              {...field}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
