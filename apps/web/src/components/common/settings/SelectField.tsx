"use client";

import { useEffect, useTransition } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
} from "@hvelv/ui/components/form";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";

interface SelectFieldOption {
  label: string;
  value: string;
}

interface SelectFieldProps {
  title: string;
  description?: string | undefined;
  onSubmit: (value: string | null) => Promise<{
    success: boolean;
    error?: string | undefined;
  }>;
  defaultValue?: string | null | undefined;
  options: SelectFieldOption[];
  placeholder?: string | undefined;
  helpText?: string | undefined;
  disabled?: boolean | undefined;
  isLoading?: boolean | undefined;
}

export function SelectField({
  title,
  description,
  onSubmit,
  defaultValue = null,
  options,
  placeholder,
  helpText,
  disabled = false,
  isLoading = false,
}: SelectFieldProps) {
  const { t } = useLingui();
  const resolvedPlaceholder = placeholder ?? t`Select an option`;
  const [isPending, startTransition] = useTransition();

  const form = useForm<{ value: string | null }>({
    defaultValues: {
      value: defaultValue,
    },
  });

  const { isDirty } = form.formState;

  // Adopt late-arriving defaultValue until the user edits.
  useEffect(() => {
    if (!isDirty) {
      form.reset({ value: defaultValue }, { keepDefaultValues: false });
    }
  }, [defaultValue, isDirty, form]);

  const handleValueChange = (value: string | null) => {
    const selectedValue = value || null;
    form.setValue("value", selectedValue, { shouldDirty: true });

    startTransition(async () => {
      try {
        const result = await onSubmit(selectedValue);
        if (result.success) {
          toast.success(t`Settings updated successfully`);
          form.reset({ value: selectedValue }, { keepDefaultValues: false });
        } else {
          toast.error(result.error || t`Failed to update settings`);
          form.setValue("value", defaultValue, { shouldValidate: false });
        }
      } catch (error) {
        console.error("Error updating settings:", error);
        toast.error(t`Failed to update settings`);
        form.setValue("value", defaultValue, { shouldValidate: false });
      }
    });
  };

  return (
    <Card className="gap-0 p-0!">
      <CardHeader className="flex flex-col gap-0 border-b py-2!">
        <CardTitle className="text-base font-medium">{title}</CardTitle>
        {description && (
          <CardDescription className="text-xs">{description}</CardDescription>
        )}
      </CardHeader>
      <Form {...form}>
        <CardContent className="flex flex-col gap-y-2 border-b px-6 py-4 last:border-none">
          <FormField
            control={form.control}
            name="value"
            render={({ field }) => (
              <FormItem className="flex flex-col gap-2 md:grid md:grid-cols-12">
                <div className="col-span-4 flex flex-col gap-2">
                  <span className="text-sm font-medium">{title}</span>
                </div>
                <div className="col-span-8 flex flex-col gap-1">
                  <FormControl>
                    <DropdownSelect
                      value={field.value}
                      placeholder={isLoading ? t`Loading` : resolvedPlaceholder}
                      disabled={disabled || isPending || isLoading}
                      options={options}
                      onValueChange={handleValueChange}
                    />
                  </FormControl>
                  {helpText && (
                    <p className="text-muted-foreground text-xs">{helpText}</p>
                  )}
                </div>
              </FormItem>
            )}
          />
        </CardContent>
        {isDirty && (
          <CardFooter className="flex items-center justify-end space-x-2 px-6 py-2">
            <span className="text-muted-foreground text-xs">
              <Trans>Changes will be saved automatically</Trans>
            </span>
          </CardFooter>
        )}
      </Form>
    </Card>
  );
}
