"use client";

import { Trans, useLingui } from "@lingui/react/macro";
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

import type { PasswordValues } from "./useTwoFactor";

interface PasswordConfirmDialogProps {
  open: boolean;
  isPasswordPending: boolean;
  form: UseFormReturn<PasswordValues>;
  onSubmit: () => void;
  onOpenChange: (open: boolean) => void;
}

export function PasswordConfirmDialog({
  open,
  isPasswordPending,
  form,
  onSubmit,
  onOpenChange,
}: PasswordConfirmDialogProps) {
  const { t } = useLingui();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            <Trans>Confirm with your password</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>Enter your account password to continue.</Trans>
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={onSubmit}>
            <DialogSection>
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      <Trans>Password</Trans>
                    </FormLabel>
                    <FormControl>
                      <Input
                        type="password"
                        autoComplete="current-password"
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
                onClick={() => onOpenChange(false)}
                text={t`Cancel`}
              />
              <Button
                type="submit"
                loading={isPasswordPending}
                text={t`Continue`}
              />
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
