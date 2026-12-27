"use client";

import type { Control, FieldValues, Path } from "react-hook-form";

import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { InfoIcon } from "@hvelv/ui/components/infoIcon";
import { Textarea } from "@hvelv/ui/components/textarea";

interface TextareaFieldProps<TFieldValues extends FieldValues = FieldValues> {
  control: Control<TFieldValues>;
  name: Path<TFieldValues>;
  label: string;
  placeholder?: string | undefined;
  description?: string | undefined;
  tooltip?: string | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
  rows?: number | undefined;
}

export function TextareaField<TFieldValues extends FieldValues = FieldValues>({
  control,
  name,
  label,
  placeholder,
  description,
  tooltip,
  disabled = false,
  className,
  rows = 3,
}: TextareaFieldProps<TFieldValues>) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <div className="flex items-center gap-1.5">
            <FormLabel>{label}</FormLabel>
            {(tooltip || description) && (
              <InfoIcon content={tooltip || description || ""} />
            )}
          </div>
          <FormControl>
            <Textarea
              {...field}
              placeholder={placeholder}
              disabled={disabled}
              rows={rows}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
