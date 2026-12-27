"use client";

import { memo, type JSX, type ReactNode } from "react";
import type { Control, FieldValues, Path } from "react-hook-form";

import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { Input } from "@hvelv/ui/components/input";
import { cn } from "@hvelv/ui/lib/utils";

import { InfoIconWithImage } from "../InfoIconWithImage";

interface InputFieldProps<TFieldValues extends FieldValues = FieldValues> {
  control: Control<TFieldValues>;
  name: Path<TFieldValues>;
  label: string;
  placeholder?: string | undefined;
  description?: string | undefined;
  tooltip?: string | undefined;
  tooltipImageName?: string | undefined;
  type?: string | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
  inputClassName?: string | undefined;
  maxLength?: number | undefined;
  helpText?: string | undefined;
  suffix?: ReactNode | undefined;
}

export const InputField = memo(function InputField<
  TFieldValues extends FieldValues = FieldValues,
>({
  control,
  name,
  label,
  placeholder,
  description,
  tooltip,
  tooltipImageName,
  type = "text",
  disabled = false,
  className,
  inputClassName,
  maxLength,
  helpText,
  suffix,
}: InputFieldProps<TFieldValues>) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => {
        const rawValue: unknown = field.value;
        const currentLength =
          typeof rawValue === "string" ? rawValue.length : 0;
        return (
          <FormItem className={className}>
            <div className="flex items-center gap-1.5">
              <FormLabel>{label}</FormLabel>
              {(tooltip || description) && (
                <InfoIconWithImage
                  content={tooltip || description || ""}
                  imageName={tooltipImageName}
                />
              )}
            </div>
            {/* Relative wrapper stays OUTSIDE FormControl so the Slot
                keeps id/aria-* on the Input itself (label association). */}
            <div className="relative">
              <FormControl>
                <Input
                  {...field}
                  value={field.value ?? ""}
                  type={type}
                  placeholder={placeholder}
                  disabled={disabled}
                  maxLength={maxLength}
                  className={cn(suffix && "pr-11", inputClassName)}
                />
              </FormControl>
              {suffix ? (
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-1.5 [&>*]:pointer-events-auto">
                  {suffix}
                </div>
              ) : null}
            </div>
            {(helpText ||
              (maxLength != null && maxLength > 0 && currentLength > 0)) && (
              <div className="text-muted-foreground flex justify-between gap-4 text-xs">
                {helpText && <span>{helpText}</span>}
                {maxLength != null && maxLength > 0 && (
                  <span
                    className={cn(
                      currentLength > maxLength * 0.9 && "text-warning",
                      currentLength >= maxLength && "text-destructive",
                    )}
                  >
                    {currentLength}/{maxLength}
                  </span>
                )}
              </div>
            )}
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}) as <TFieldValues extends FieldValues = FieldValues>(
  props: InputFieldProps<TFieldValues>,
) => JSX.Element;
