/* @license Enterprise */

"use client";

import { useLingui } from "@lingui/react/macro";
import type { UseFormReturn } from "react-hook-form";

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

interface RotateCredentialsValues {
  accessKeyId: string;
  secretAccessKey: string;
}

interface RotateCredsProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  form: UseFormReturn<RotateCredentialsValues>;
  isPending: boolean;
  onSubmit: (values: RotateCredentialsValues) => void;
}

export function RotateCredentialsDialog({
  open,
  onOpenChange,
  form,
  isPending,
  onSubmit,
}: RotateCredsProps) {
  const { t } = useLingui();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t`Rotate credentials`}</DialogTitle>
          <DialogDescription>
            {t`We never show stored secrets again. Rotating replaces the existing keys immediately.`}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
            <DialogSection className="space-y-4 pb-2">
              <FormField
                control={form.control}
                name="accessKeyId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t`New access key`}</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        autoComplete="off"
                        disabled={isPending}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="secretAccessKey"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t`New secret key`}</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="password"
                        autoComplete="new-password"
                        disabled={isPending}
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
                onClick={() => onOpenChange(false)}
                text={t`Cancel`}
              />
              <Button
                type="submit"
                disabled={isPending}
                loading={isPending}
                text={t`Rotate credentials`}
              />
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
