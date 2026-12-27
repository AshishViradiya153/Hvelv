"use client";

import { useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Trans, useLingui } from "@lingui/react/macro";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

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
import { TextareaAutosize } from "@hvelv/ui/components/textareaAutosize";

import type { TaskSectionSummary } from "@/features/datarooms/lib";
import { createBoardSection, updateBoardSection } from "@/lib/actions/board";

type ManageTaskSectionMode =
  { kind: "create" } | { kind: "edit"; section: TaskSectionSummary };

interface ManageTaskProps {
  isOpen: boolean;
  onClose: () => void;
  mode: ManageTaskSectionMode | null;
  dataRoomId: string;
  organizationId: string;
  onSuccess?: (() => void) | undefined;
}

export function ManageTaskSectionDialog({
  isOpen,
  onClose,
  mode,
  dataRoomId,
  organizationId,
  onSuccess,
}: ManageTaskProps) {
  const { t } = useLingui();
  const [isSaving, setIsSaving] = useState(false);

  const sectionFormSchema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .trim()
          .min(1, t`Name is required`)
          .max(120, t`Name is too long`),
        description: z
          .string()
          .max(500, t`Description is too long`)
          .optional(),
      }),
    [t],
  );

  type SectionValues = z.infer<typeof sectionFormSchema>;

  const form = useForm<SectionValues>({
    resolver: zodResolver(sectionFormSchema),
    defaultValues: {
      name: "",
      description: "",
    },
  });

  useEffect(() => {
    if (!isOpen || !mode) return;

    if (mode.kind === "create") {
      form.reset({ name: "", description: "" });
      return;
    }

    form.reset({
      name: mode.section.name,
      description: mode.section.description ?? "",
    });
  }, [form, isOpen, mode]);

  const handleClose = () => {
    if (!isSaving) onClose();
  };

  const handleSubmit = async (values: SectionValues) => {
    if (!mode) return;

    setIsSaving(true);
    try {
      const description = values.description?.trim() || null;

      if (mode.kind === "create") {
        const result = await createBoardSection({
          dataRoomId,
          organizationId,
          name: values.name.trim(),
          description,
        });

        if (!result.success) {
          form.setError("name", {
            message: result.error || t`Failed to create section`,
          });
          return;
        }

        toast.success(t`Section created`);
      } else {
        const result = await updateBoardSection({
          dataRoomId,
          organizationId,
          sectionId: mode.section.id,
          name: values.name.trim(),
          description,
        });

        if (!result.success) {
          form.setError("name", {
            message: result.error || t`Failed to update section`,
          });
          return;
        }

        toast.success(t`Section updated`);
      }

      onSuccess?.();
      onClose();
    } catch (error) {
      console.error("Error saving section:", error);
      toast.error(
        mode.kind === "create"
          ? t`Failed to create section`
          : t`Failed to update section`,
      );
    } finally {
      setIsSaving(false);
    }
  };

  const title = mode?.kind === "edit" ? t`Edit section` : t`Add section`;
  const description =
    mode?.kind === "edit"
      ? t`Update how this section appears on the tasks board.`
      : t`Group related tasks into a section with a name and optional description.`;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit((values) => void handleSubmit(values))}
          >
            <DialogSection className="space-y-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      <Trans>Name</Trans>
                    </FormLabel>
                    <FormControl>
                      <Input
                        placeholder={t`e.g. Legal review`}
                        disabled={isSaving}
                        autoFocus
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
                      <Trans>Description</Trans>
                      <span className="text-muted-foreground font-normal">
                        {" "}
                        (<Trans>optional</Trans>)
                      </span>
                    </FormLabel>
                    <FormControl>
                      <TextareaAutosize
                        placeholder={t`What belongs in this section?`}
                        disabled={isSaving}
                        minRows={2}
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
                onClick={handleClose}
                disabled={isSaving}
                text={t`Cancel`}
              />
              <Button
                type="submit"
                loading={isSaving}
                disabled={isSaving}
                text={isSaving ? t`Saving` : t`Save`}
              />
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
