"use client";

import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { UseFormReturn } from "react-hook-form";

import { Badge } from "@hvelv/ui/components/badge";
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
import { Textarea } from "@hvelv/ui/components/textarea";

import { CreateFolderSubmitButton } from "./CreateFolderSubmitButton";
import type { BulkFolderValues } from "./useCreateFolderDialog";

interface BulkFoldersFormProps {
  form: UseFormReturn<BulkFolderValues>;
  isPending: boolean;
  duplicateFolderNames: string[];
  validFolderCount: number;
  onCancel: () => void;
  onSubmit: (data: BulkFolderValues) => void;
}

export function BulkFoldersForm({
  form,
  isPending,
  duplicateFolderNames,
  validFolderCount,
  onCancel,
  onSubmit,
}: BulkFoldersFormProps) {
  const { t } = useLingui();
  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)}>
        <DialogSection>
          <FormField
            control={form.control}
            name="names"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  <Trans>Folder Names</Trans>
                </FormLabel>
                <FormControl>
                  <Textarea
                    placeholder={t`Enter folder names separated by commas\nExample: folder 1, folder 2, folder 3`}
                    autoComplete="off"
                    disabled={isPending}
                    rows={6}
                    autoFocus
                    {...field}
                  />
                </FormControl>
                <FormMessage />
                <div className="space-y-2">
                  <p className="text-muted-foreground text-sm">
                    <Trans>Enter folder names separated by commas.</Trans>
                  </p>
                  {validFolderCount > 0 && (
                    <div className="flex items-center gap-1 text-xs">
                      <span className="text-muted-foreground font-medium">
                        <Plural
                          value={validFolderCount}
                          one="# valid folder"
                          other="# valid folders"
                        />
                      </span>
                    </div>
                  )}
                  {duplicateFolderNames.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1 text-xs">
                        <span className="text-destructive font-medium">
                          <Plural
                            value={duplicateFolderNames.length}
                            one="# duplicate folder:"
                            other="# duplicate folders:"
                          />
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {duplicateFolderNames.map((name) => (
                          <Badge key={name} variant="destructive" size="xs">
                            {name}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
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
            createLabel={t`Create Folders`}
            creatingLabel={t`Creating`}
          />
        </DialogFooter>
      </form>
    </Form>
  );
}
