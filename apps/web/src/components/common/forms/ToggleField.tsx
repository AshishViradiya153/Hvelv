"use client";

import type { ReactNode } from "react";
import {
  useWatch,
  type Control,
  type FieldValues,
  type Path,
} from "react-hook-form";

import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { InfoIcon } from "@hvelv/ui/components/infoIcon";
import { Switch } from "@hvelv/ui/components/switch";

interface ToggleFieldProps<TFieldValues extends FieldValues = FieldValues> {
  control: Control<TFieldValues>;
  name: Path<TFieldValues>;
  label: string;
  description?: string | undefined;
  tooltip?: string | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
  thumbIcon?: ReactNode | undefined;
  onCheckedChange?:
    ((checked: boolean, set: (value: boolean) => void) => void) | undefined;
}

function ToggleFieldInner<TFieldValues extends FieldValues = FieldValues>({
  control,
  name,
  label,
  description,
  tooltip,
  disabled = false,
  className,
  thumbIcon,
  onCheckedChange,
}: ToggleFieldProps<TFieldValues>) {
  void useWatch({ control, name });

  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5">
              <FormLabel className="mb-0!">{label}</FormLabel>
              {(tooltip || description) && (
                <InfoIcon content={tooltip || description || ""} />
              )}
            </div>
            <FormControl>
              <Switch
                checked={field.value ?? false}
                thumbIcon={thumbIcon}
                disabled={disabled}
                onCheckedChange={(next) => {
                  if (onCheckedChange) {
                    onCheckedChange(next, field.onChange);
                    return;
                  }
                  field.onChange(next);
                }}
              />
            </FormControl>
          </div>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

export const ToggleField = ToggleFieldInner;
