"use client";

import * as React from "react";
import { useCallback, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Trans, useLingui } from "@lingui/react/macro";
import { Controller, useForm } from "react-hook-form";
import * as z from "zod";

import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { Input } from "@hvelv/ui/components/input";

import {
  getFileBase,
  getFileExt,
  joinFileName,
} from "@/lib/utils/file/fileNameParts";

type RenameOutcome =
  { success: true } | { success: false; error?: string | undefined };

type RenameFileDialogProps = {
  isOpen: boolean;
  onClose: () => void;
  fileName: string;
  title: React.ReactNode;
  label: React.ReactNode;
  placeholder: string;
  submitText: string;
  descriptionLabel: string;
  onSubmit: (name: string) => Promise<RenameOutcome>;
  onSuccess?: ((newName: string) => void) | undefined;
};

export function RenameFileDialog({
  isOpen,
  onClose,
  fileName,
  title,
  label,
  placeholder,
  submitText,
  descriptionLabel,
  onSubmit,
  onSuccess,
}: RenameFileDialogProps) {
  const { t } = useLingui();
  const [saving, setSaving] = useState(false);

  const ext = useMemo(() => getFileExt(fileName), [fileName]);
  const base = useMemo(() => getFileBase(fileName), [fileName]);

  const schema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .min(1, t`Name is required`)
          .max(255, t`Name is too long`),
        extension: z.string().max(20, t`Extension is too long`),
      }),
    [t],
  );

  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { name: base, extension: ext },
  });

  React.useEffect(() => {
    if (isOpen) {
      form.reset({ name: base, extension: ext });
    }
  }, [fileName, isOpen, form, base, ext]);

  const handleSubmit = useCallback(
    async (values: z.infer<typeof schema>) => {
      setSaving(true);
      try {
        const finalName = joinFileName(values.name, values.extension);
        const result = await onSubmit(finalName);

        if (result.success) {
          onSuccess?.(finalName);
          onClose();
        } else {
          form.setError("name", {
            message: result.error || t`Failed to rename`,
          });
        }
      } catch (err) {
        form.setError("name", {
          message:
            err instanceof Error ? err.message : t`Unknown error occurred`,
        });
      } finally {
        setSaving(false);
      }
    },
    [onSubmit, onSuccess, onClose, form, t],
  );

  const handleClose = useCallback(() => {
    if (!saving) {
      form.reset({ name: base, extension: ext });
      onClose();
    }
  }, [saving, form, base, ext, onClose]);

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="sr-only">
            <Trans>
              Enter a new name for the {descriptionLabel}{" "}
              <span className="font-semibold">&ldquo;{fileName}&rdquo;</span>
            </Trans>
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(handleSubmit)}
            className="space-y-4"
          >
            <DialogSection>
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{label}</FormLabel>
                    <FormControl>
                      <div className="flex">
                        <Input
                          placeholder={placeholder}
                          autoComplete="off"
                          disabled={saving}
                          className="flex-1 rounded-r-none"
                          {...field}
                        />
                        <Controller
                          control={form.control}
                          name="extension"
                          render={({ field: extField }) => (
                            <div className="bg-muted border-border text-muted-foreground flex items-center rounded-r-md border border-l-0 px-3 py-1.5 text-sm">
                              {extField.value || ".ext"}
                            </div>
                          )}
                        />
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </DialogSection>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={handleClose}
                disabled={saving}
                text={t`Cancel`}
              />
              <Button
                type="submit"
                disabled={saving || !form.formState.isValid}
                loading={saving}
                text={submitText}
              />
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
