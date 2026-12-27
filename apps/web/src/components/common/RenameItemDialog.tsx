"use client";

import { useCallback, useEffect, useMemo, useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { select } from "@lingui/core/macro";
import { Select, useLingui } from "@lingui/react/macro";
import { useForm, type Resolver } from "react-hook-form";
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

type ItemNameValues = { name: string };

function createItemNameSchema(messages: { required: string; tooLong: string }) {
  return z.object({
    name: z.string().min(1, messages.required).max(255, messages.tooLong),
  });
}

type RenameSubmitOutcome = {
  success: boolean;
  error?: string | undefined;
  data?: { id: string; name: string } | undefined;
};

interface RenameItemDialogProps {
  isOpen: boolean;
  onClose: () => void;
  defaultName: string;
  onSuccess?: ((data?: { id: string; name: string }) => void) | undefined;
  onSubmit: (data: { name: string }) => Promise<RenameSubmitOutcome>;
  title: string;
  label: string;
  placeholder: string;
  submitButtonText: string;
  itemType?: string | undefined;
  itemLabel?: string | undefined;
  resolver?: Resolver<ItemNameValues> | undefined;
}

export const RenameItemDialog = ({
  isOpen,
  onClose,
  defaultName,
  onSuccess,
  onSubmit,
  title,
  label,
  placeholder,
  submitButtonText,
  itemType = "item",
  itemLabel,
  resolver: resolverProp,
}: RenameItemDialogProps) => {
  const { t } = useLingui();
  const [isPending, startTransition] = useTransition();

  const displayItem = itemLabel ?? itemType;

  const defaultNameSchema = useMemo(
    () =>
      createItemNameSchema({
        required: t`Name is required`,
        tooLong: t`Name is too long`,
      }),
    [t],
  );

  const form = useForm<ItemNameValues>({
    resolver: resolverProp ?? zodResolver(defaultNameSchema),
    defaultValues: {
      name: defaultName,
    },
    mode: "onSubmit",
    reValidateMode: "onBlur",
  });

  useEffect(() => {
    if (isOpen) {
      form.reset({ name: defaultName });
    }
  }, [defaultName, form, isOpen]);

  const handleSubmit = useCallback(
    (data: ItemNameValues) => {
      startTransition(async () => {
        try {
          const result = await onSubmit({ name: data.name.trim() });

          if (!result.success) {
            form.setError("name", {
              message:
                result.error ||
                select(itemType, {
                  folder: t`Failed to rename folder`,
                  agreement: t`Failed to rename agreement`,
                  group: t`Failed to rename group`,
                  dataroom: t`Failed to rename data room`,
                  document: t`Failed to rename document`,
                  other: t`Failed to rename ${displayItem}`,
                }),
            });
            return;
          }

          onSuccess?.(result.data);
          onClose();
        } catch (error) {
          console.error(`Error renaming ${itemType}:`, error);
          form.setError("name", {
            message:
              error instanceof Error
                ? error.message
                : select(itemType, {
                    folder: t`Failed to rename folder`,
                    agreement: t`Failed to rename agreement`,
                    group: t`Failed to rename group`,
                    dataroom: t`Failed to rename data room`,
                    document: t`Failed to rename document`,
                    other: t`Failed to rename ${displayItem}`,
                  }),
          });
        }
      });
    },
    [displayItem, form, itemType, onClose, onSubmit, onSuccess, t],
  );

  const handleClose = useCallback(() => {
    if (!isPending) {
      form.reset({ name: defaultName });
      onClose();
    }
  }, [defaultName, form, isPending, onClose]);

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="sr-only">
            <Select
              value={itemType}
              _folder="Enter a new name for the folder “{defaultName}”."
              _agreement="Enter a new name for the agreement “{defaultName}”."
              _group="Enter a new name for the group “{defaultName}”."
              _dataroom="Enter a new name for the data room “{defaultName}”."
              _document="Enter a new name for the document “{defaultName}”."
              other="Enter a new name for the {displayItem} “{defaultName}”."
            />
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
                      <Input
                        placeholder={placeholder}
                        autoComplete="off"
                        disabled={form.formState.isSubmitting || isPending}
                        {...field}
                      />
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
                disabled={form.formState.isSubmitting || isPending}
                onClick={handleClose}
                text={t`Cancel`}
              />
              <Button
                type="submit"
                disabled={form.formState.isSubmitting || isPending}
                text={submitButtonText}
                loading={form.formState.isSubmitting || isPending}
              />
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};
