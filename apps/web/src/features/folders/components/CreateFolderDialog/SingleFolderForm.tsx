"use client";

import { Trans, useLingui } from "@lingui/react/macro";
import type { UseFormReturn } from "react-hook-form";

import { Button } from "@hvelv/ui/components/button";
import { DialogFooter, DialogSection } from "@hvelv/ui/components/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { Input } from "@hvelv/ui/components/input";

import { CreateFolderSubmitButton } from "./CreateFolderSubmitButton";
import type { FolderValues } from "./useCreateFolderDialog";

interface SingleFolderFormProps {
  form: UseFormReturn<FolderValues>;
  isPending: boolean;
  submitDisabled: boolean;
  onCancel: () => void;
  onSubmit: (data: FolderValues) => void;
}

export function SingleFolderForm({
  form,
  isPending,
  submitDisabled,
  onCancel,
  onSubmit,
}: SingleFolderFormProps) {
  const { t } = useLingui();
  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)}>
        <DialogSection>
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  <Trans>Folder Name</Trans>
                </FormLabel>
                <FormControl>
                  <Input
                    placeholder={t`Enter folder name`}
                    autoComplete="off"
                    disabled={isPending}
                    autoFocus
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
            disabled={isPending}
            onClick={onCancel}
            text={t`Cancel`}
          />
          <CreateFolderSubmitButton
            isPending={isPending}
            disabled={submitDisabled}
            createLabel={t`Create Folder`}
            creatingLabel={t`Creating`}
          />
        </DialogFooter>
      </form>
    </Form>
  );
}
