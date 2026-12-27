"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLingui } from "@lingui/react/macro";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import * as z from "zod";

import {
  AccessListComposer,
  type AccessListComposerHandle,
} from "@hvelv/ui/components/accessListComposer";
import { Button } from "@hvelv/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";
import { CsvAccessListImport } from "@hvelv/ui/components/csvAccessListImport/index";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { Input } from "@hvelv/ui/components/input";
import { Switch } from "@hvelv/ui/components/switch";
import { Textarea } from "@hvelv/ui/components/textarea";

import {
  mergeAccessListItems,
  useCsvImportCopy,
} from "@/components/common/csvImportCopy";
import { DangerZoneShell } from "@/features/organization/components/settings/danger/DangerZoneShell";

import { DeleteDialog } from "../DeleteDialog";

export type SettingsFieldResult =
  | { success: true; suppressToast?: boolean | undefined }
  | {
      success: false;
      error?: string | undefined;
      suppressErrorToast?: boolean | undefined;
    };

interface SettingsFieldBaseProps {
  title: string;
  description?: string | undefined;
  helpText?: string | undefined;
  disabled?: boolean | undefined;
  isLoading?: boolean | undefined;
  deleteAction?:
    | {
        label: string;
        description?: string | undefined;
        onDelete: () => Promise<{
          success: boolean;
          error?: string | undefined;
        }>;
        confirmText?: string | undefined;
      }
    | undefined;
}

type TextSettingsFieldProps = SettingsFieldBaseProps & {
  type?: "text" | "textarea" | "accessList" | undefined;
  defaultValue?: string | undefined;
  placeholder?: string | undefined;
  maxLength?: number | undefined;
  /** When false, empty string is allowed (optional field). Default true. */
  required?: boolean | undefined;
  onSubmit: (data: { value: string }) => Promise<SettingsFieldResult>;
};

type ToggleSettingsFieldProps = SettingsFieldBaseProps & {
  type: "toggle";
  defaultValue?: boolean | undefined;
  onSubmit: (data: { value: boolean }) => Promise<SettingsFieldResult>;
};

type SettingsFieldProps = TextSettingsFieldProps | ToggleSettingsFieldProps;

function createTextSchemaRequired(requiredMessage: string) {
  return z.object({
    value: z.string().min(1, requiredMessage),
  });
}

const textSchemaOptional = z.object({
  value: z.string(),
});

const toggleSchema = z.object({
  value: z.boolean(),
});

function useSettingsDelete(
  deleteAction: SettingsFieldBaseProps["deleteAction"],
) {
  const { t } = useLingui();
  const [isDeleting, setIsDeleting] = useTransition();
  const handleDelete = useCallback(() => {
    if (!deleteAction) return;
    const confirmed = window.confirm(
      deleteAction.confirmText ||
        t`Are you sure? This action cannot be undone.`,
    );
    if (!confirmed) return;
    setIsDeleting(async () => {
      try {
        const result = await deleteAction.onDelete();
        if (result.success) {
          const label = deleteAction.label;
          toast.success(t`${label} completed successfully`);
        } else {
          toast.error(result.error || t`Failed to complete action`);
        }
      } catch (error) {
        console.error("Error completing delete action:", error);
        toast.error(t`Failed to complete action`);
      }
    });
  }, [deleteAction, setIsDeleting, t]);
  return { isDeleting, handleDelete };
}

function TextSettingsField(props: TextSettingsFieldProps) {
  const {
    title,
    description,
    helpText,
    disabled = false,
    isLoading = false,
    deleteAction,
    onSubmit,
    placeholder,
    maxLength,
  } = props;
  const type = props.type ?? "text";
  const required = props.required ?? true;
  const defaultFormValue = props.defaultValue ?? "";
  const { t } = useLingui();
  const csvImportCopy = useCsvImportCopy();
  const [isPending, startTransition] = useTransition();
  const { isDeleting, handleDelete } = useSettingsDelete(deleteAction);
  const fieldDisabled = disabled || isPending || isLoading;

  const textSchemaRequired = useMemo(
    () => createTextSchemaRequired(t`This field is required`),
    [t],
  );
  const schema = required ? textSchemaRequired : textSchemaOptional;

  const form = useForm<{ value: string }>({
    resolver: zodResolver(schema),
    defaultValues: { value: defaultFormValue },
  });
  const { isDirty } = form.formState;
  const accessListComposerRef = useRef<AccessListComposerHandle>(null);

  useEffect(() => {
    if (!form.formState.isDirty) {
      form.reset({ value: defaultFormValue }, { keepDefaultValues: false });
    }
  }, [defaultFormValue, form]);

  const handleSubmit = useCallback(
    (data: { value: string }) => {
      startTransition(async () => {
        const submittedValue =
          type === "accessList"
            ? (accessListComposerRef.current?.commitPending() ?? data.value)
            : data.value;
        try {
          const result = await onSubmit({ value: submittedValue });
          if (result.success) {
            if (!result.suppressToast) {
              toast.success(t`Settings updated successfully`);
            }
            form.reset({ value: submittedValue }, { keepDefaultValues: false });
          } else if (!result.suppressErrorToast) {
            toast.error(result.error || t`Failed to update settings`);
          }
        } catch (error) {
          console.error("Error updating settings:", error);
          toast.error(t`Failed to update settings`);
        }
      });
    },
    [form, onSubmit, t, type],
  );

  return (
    <Card className="gap-0 p-0!">
      <CardHeader className="flex flex-col gap-0 border-b py-2!">
        <CardTitle className="text-base font-medium">{title}</CardTitle>
        {description && (
          <CardDescription className="text-xs">{description}</CardDescription>
        )}
      </CardHeader>
      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(handleSubmit)}
          aria-busy={isLoading || undefined}
        >
          <CardContent className="flex flex-col gap-y-2 border-b px-6 py-4 last:border-none">
            {type === "textarea" ? (
              <FormField
                control={form.control}
                name="value"
                render={({ field }) => (
                  <FormItem className="flex flex-col md:grid md:grid-cols-12">
                    <div className="col-span-4 flex flex-col gap-2">
                      <FormLabel className="text-sm">{title}</FormLabel>
                    </div>
                    <div className="col-span-8 flex flex-col gap-1">
                      <FormControl>
                        <Textarea
                          {...field}
                          placeholder={placeholder}
                          maxLength={maxLength}
                          disabled={fieldDisabled}
                          aria-busy={isLoading || undefined}
                          rows={3}
                        />
                      </FormControl>
                      {helpText && (
                        <p className="text-muted-foreground text-xs">
                          {helpText}
                        </p>
                      )}
                      <FormMessage />
                    </div>
                  </FormItem>
                )}
              />
            ) : type === "accessList" ? (
              <FormField
                control={form.control}
                name="value"
                render={({ field }) => (
                  <FormItem className="flex flex-col md:grid md:grid-cols-12">
                    <div className="col-span-4 flex flex-col gap-2">
                      <FormLabel className="text-sm">{title}</FormLabel>
                    </div>
                    <div className="col-span-8 flex flex-col gap-1">
                      <FormControl>
                        <AccessListComposer
                          ref={accessListComposerRef}
                          value={field.value}
                          onChange={field.onChange}
                          placeholder={placeholder}
                          disabled={fieldDisabled}
                          editorAriaLabel={title}
                          hint={helpText}
                        />
                      </FormControl>
                      <CsvAccessListImport
                        onImport={(items) =>
                          field.onChange(
                            mergeAccessListItems(field.value, items),
                          )
                        }
                        disabled={fieldDisabled}
                        copy={csvImportCopy}
                      />
                      <FormMessage />
                    </div>
                  </FormItem>
                )}
              />
            ) : (
              <FormField
                control={form.control}
                name="value"
                render={({ field }) => (
                  <FormItem className="flex flex-col gap-2 md:grid md:grid-cols-12">
                    <div className="col-span-4 flex flex-col gap-2">
                      <FormLabel className="text-sm">{title}</FormLabel>
                    </div>
                    <div className="col-span-8 flex flex-col gap-1">
                      <FormControl>
                        <Input
                          {...field}
                          placeholder={placeholder}
                          maxLength={maxLength}
                          disabled={fieldDisabled}
                          aria-busy={isLoading || undefined}
                        />
                      </FormControl>
                      {helpText && (
                        <p className="text-muted-foreground text-xs">
                          {helpText}
                        </p>
                      )}
                      <FormMessage />
                    </div>
                  </FormItem>
                )}
              />
            )}
          </CardContent>
          <CardFooter className="flex items-center justify-end space-x-2 px-6 py-2">
            {deleteAction && (
              <Button
                type="button"
                variant="destructive"
                onClick={handleDelete}
                disabled={isDeleting || isPending || isLoading}
                loading={isDeleting}
                text={deleteAction.label}
              />
            )}
            <Button
              type="submit"
              disabled={isPending || isLoading || disabled || !isDirty}
              loading={isPending}
              text={isPending ? t`Saving` : t`Save changes`}
            />
          </CardFooter>
        </form>
      </Form>
    </Card>
  );
}

function ToggleSettingsField(props: ToggleSettingsFieldProps) {
  const {
    title,
    description,
    disabled = false,
    isLoading = false,
    deleteAction,
    onSubmit,
  } = props;
  const defaultFormValue = props.defaultValue ?? false;
  const { t } = useLingui();
  const [isPending, startTransition] = useTransition();
  const { isDeleting, handleDelete } = useSettingsDelete(deleteAction);
  const fieldDisabled = disabled || isPending || isLoading;

  const form = useForm<{ value: boolean }>({
    resolver: zodResolver(toggleSchema),
    defaultValues: { value: defaultFormValue },
  });

  useEffect(() => {
    if (!form.formState.isDirty) {
      form.reset({ value: defaultFormValue }, { keepDefaultValues: false });
    }
  }, [defaultFormValue, form]);

  const handleToggleChange = (checked: boolean, currentValue: boolean) => {
    startTransition(async () => {
      try {
        const result = await onSubmit({ value: checked });
        if (result.success) {
          if (!result.suppressToast) {
            toast.success(t`Settings updated successfully`);
          }
          form.reset({ value: checked }, { keepDefaultValues: false });
        } else {
          form.setValue("value", currentValue, { shouldValidate: false });
          if (!result.suppressErrorToast) {
            toast.error(result.error || t`Failed to update settings`);
          }
        }
      } catch (error) {
        console.error("Error updating settings:", error);
        form.setValue("value", currentValue, { shouldValidate: false });
        toast.error(t`Failed to update settings`);
      }
    });
  };

  return (
    <Card className="gap-0 p-0!">
      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(() => undefined)}
          aria-busy={isLoading || undefined}
        >
          <CardContent className="flex flex-col gap-y-2 border-b px-6 py-4 last:border-none">
            <FormField
              control={form.control}
              name="value"
              render={({ field }) => (
                <FormItem className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <FormLabel className="text-sm">{title}</FormLabel>
                    {description && (
                      <p className="text-muted-foreground text-xs">
                        {description}
                      </p>
                    )}
                  </div>
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={(checked) => {
                        const previousValue = field.value;
                        field.onChange(checked);
                        handleToggleChange(checked, previousValue);
                      }}
                      disabled={fieldDisabled}
                      aria-busy={isLoading || undefined}
                    />
                  </FormControl>
                </FormItem>
              )}
            />
          </CardContent>
          {deleteAction && (
            <CardFooter className="flex items-center justify-end space-x-2 px-6 py-2">
              <Button
                type="button"
                variant="destructive"
                onClick={handleDelete}
                disabled={isDeleting || isPending || isLoading}
                loading={isDeleting}
                text={deleteAction.label}
              />
            </CardFooter>
          )}
        </form>
      </Form>
    </Card>
  );
}

export function SettingsField(props: SettingsFieldProps) {
  if (props.type === "toggle") {
    return <ToggleSettingsField {...props} />;
  }
  return <TextSettingsField {...props} />;
}

interface DangerZoneProps {
  title?: string | undefined;
  description: string;
  actionLabel: string;
  onAction: () => Promise<{ success: boolean; error?: string | undefined }>;
  confirmText?: string | undefined;
  confirmationWord?: string | undefined;
}

export function DangerZone({
  title,
  description,
  actionLabel,
  onAction,
  confirmText,
  confirmationWord,
}: DangerZoneProps) {
  const { t } = useLingui();
  const resolvedTitle = title ?? t`Danger Zone`;
  const resolvedConfirmationWord = confirmationWord ?? t`delete`;
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleAction = async (): Promise<{
    success: boolean;
    error?: string | undefined;
  }> => {
    setIsDeleting(true);
    try {
      const result = await onAction();
      if (result.success) {
        const label = actionLabel;
        toast.success(t`${label} completed successfully`);
        setIsDialogOpen(false);
      } else {
        toast.error(result.error || t`Failed to complete action`);
      }
      return result;
    } catch (error) {
      console.error("Error completing danger zone action:", error);
      toast.error(t`Failed to complete action`);
      return {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : t`An unexpected error occurred`,
      };
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <DangerZoneShell
        title={resolvedTitle}
        actionLabel={actionLabel}
        description={<p>{description}</p>}
        onOpen={() => setIsDialogOpen(true)}
        disabled={isDeleting}
      />

      <DeleteDialog
        isOpen={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
        onConfirm={handleAction}
        title={actionLabel}
        description={description}
        confirmText={confirmText}
        confirmWord={resolvedConfirmationWord}
        confirmLabel={actionLabel}
      />
    </>
  );
}
