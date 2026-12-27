"use client";

import { useMemo, useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Trans, useLingui } from "@lingui/react/macro";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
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
import { Textarea } from "@hvelv/ui/components/textarea";

import { useGroupActions } from "@/features/sharing";

type GroupValues = {
  name: string;
  description?: string | undefined;
};

interface CreateGroupDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (() => void) | undefined;
  dataRoomId: string;
  organizationId: string;
  organizationSlug: string;
}

export function CreateGroupDialog({
  isOpen,
  onClose,
  onSuccess,
  dataRoomId,
  organizationId,
  organizationSlug,
}: CreateGroupDialogProps) {
  const { t } = useLingui();
  const [isPending, startTransition] = useTransition();
  const { create } = useGroupActions({ organizationSlug, organizationId });

  const groupSchema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .min(1, t`Group name is required`)
          .max(255, t`Group name is too long`),
        description: z
          .string()
          .max(500, t`Description is too long`)
          .optional(),
      }),
    [t],
  );

  const form = useForm<GroupValues>({
    resolver: zodResolver(groupSchema),
    defaultValues: {
      name: "",
      description: "",
    },
    mode: "onSubmit",
    reValidateMode: "onBlur",
  });

  const handleSubmit = (data: GroupValues) => {
    startTransition(async () => {
      try {
        const result = await create({
          name: data.name,
          description: data.description,
          allowForEveryone: false,
          enableAllowList: false,
          allowList: [],
          dataRoomId,
        });

        if (!result.success) {
          form.setError("name", {
            message: result.error || t`Failed to create group`,
          });
          return;
        }

        form.reset();

        const groupName = result.data.name;
        toast.success(t`Group created successfully`, {
          description: t`Group "${groupName}" has been created.`,
        });
        onSuccess?.();
        onClose();
      } catch (error) {
        console.error("Error creating group:", error);
        form.setError("name", {
          message:
            error instanceof Error ? error.message : t`Failed to create group`,
        });
      }
    });
  };

  const handleClose = () => {
    form.reset();
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            <Trans>Create Group</Trans>
          </DialogTitle>
          <DialogDescription className="sr-only">
            <Trans>
              Create a new group to manage viewers, links, and permissions.
            </Trans>
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(handleSubmit)}
            className="space-y-4"
          >
            <DialogSection>
              <div className="space-y-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        <Trans>Group Name</Trans>
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder={t`e.g., Investors, Board Members, Clients`}
                          autoComplete="off"
                          disabled={form.formState.isSubmitting || isPending}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        <Trans>Description (Optional)</Trans>
                      </FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder={t`Add a description for this group...`}
                          rows={3}
                          disabled={form.formState.isSubmitting || isPending}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </DialogSection>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={handleClose}
                disabled={form.formState.isSubmitting || isPending}
                text={t`Cancel`}
              />
              <Button
                type="submit"
                disabled={form.formState.isSubmitting || isPending}
                text={
                  form.formState.isSubmitting || isPending
                    ? t`Creating`
                    : t`Create Group`
                }
                loading={form.formState.isSubmitting || isPending}
              />
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
