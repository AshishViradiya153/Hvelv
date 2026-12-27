"use client";

import { useMemo, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLingui } from "@lingui/react/macro";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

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

import { DataroomPurposeField } from "@/features/datarooms/components/DataroomPurposeField";
import { normalizePurposeInput } from "@/features/datarooms/shared/rooms/validatePurpose.ts";
import { useActiveOrganization } from "@/features/organization";
import { createRoom } from "@/lib/actions/room";
import { invalidateOrgRooms } from "@/lib/query/invalidation";
import { createActionKey } from "@/lib/query/mutations";
import {
  dataroomFormSchema,
  type DataroomValues,
} from "@/lib/schemas/dataroomSchema";
import { roomUrlBySlug } from "@/lib/utils";

interface CreateDataroomDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (() => void) | undefined;
  organizationSlug?: string | undefined;
}

export function CreateDataroomDialog({
  isOpen,
  onClose,
  onSuccess,
  organizationSlug: organizationSlugProp,
}: CreateDataroomDialogProps) {
  const { t } = useLingui();
  const router = useRouter();
  const { activeOrganization } = useActiveOrganization();
  const [isPending, startTransition] = useTransition();
  // One key per intent: a double click must not leave two rooms behind.
  const createKeyRef = useRef<string | null>(null);

  const organizationSlug =
    organizationSlugProp ?? activeOrganization?.slug ?? "";

  const validationMessages = useMemo(
    () => ({
      nameRequired: t`Name is required`,
      nameTooLong: t`Name is too long`,
      purposeRequired: t`Purpose is required`,
      purposeTypeRequired: t`Purpose type is required`,
      customPurposeRequired: t`Custom purpose is required when 'Other' is selected`,
      customPurposeMax: t`Custom purpose must be less than 255 characters`,
    }),
    [t],
  );

  const schema = useMemo(
    () => dataroomFormSchema(validationMessages),
    [validationMessages],
  );

  const form = useForm<DataroomValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: "",
      purpose: "",
      purposeType: "",
      customPurpose: "",
    },
    mode: "onChange",
  });

  const purpose = form.watch("purpose");
  const purposeType = form.watch("purposeType");

  const handleClose = () => {
    form.reset();
    onClose();
  };

  const onSubmit = (data: DataroomValues) => {
    startTransition(async () => {
      try {
        const { customPurpose } = normalizePurposeInput(
          data.purposeType,
          data.customPurpose,
        );

        const organizationId = activeOrganization?.id;
        if (!organizationId) {
          form.setError("name", { message: t`Organization not ready` });
          return;
        }

        createKeyRef.current ??= createActionKey();
        const result = await createRoom({
          name: data.name.trim(),
          organizationId,
          purposeType: data.purposeType,
          customPurpose,
          idempotencyKey: createKeyRef.current,
        });
        if (result.success) {
          createKeyRef.current = null;
        }

        if (!result.success) {
          const msg = result.error || t`Failed to create data room`;
          form.setError("name", { message: msg });
          return;
        }

        form.reset();

        if (activeOrganization.slug) {
          await invalidateOrgRooms(activeOrganization.slug);
        }
        onSuccess?.();

        const dataroom = result.data;
        const slug = organizationSlug || activeOrganization.slug;
        const navigatePath = slug
          ? roomUrlBySlug(slug, dataroom.id)
          : `/organization/${activeOrganization.id}/datarooms`;
        const createdItemName = dataroom.name;
        toast.success(t`Data room created`, {
          description: t`Click on the button to open "${createdItemName}"`,
          action: {
            label: t`Open`,
            onClick: () => router.push(navigatePath),
          },
        });

        onClose();
      } catch (error) {
        form.setError("name", {
          message:
            error instanceof Error
              ? error.message
              : t`Failed to create data room`,
        });
      }
    });
  };

  const labels = useMemo(
    () => ({
      purposeLabel: t`Purpose`,
      purposeTooltip: t`Select the primary purpose for this data room.`,
      purposePlaceholder: t`Select purpose`,
      purposeTypeLabel: t`Purpose Type`,
      purposeTypeTooltip: t`Shows as Purpose > Type for the selected purpose.`,
      purposeTypePlaceholder: t`Select type`,
      customPurposeLabel: t`Custom Purpose`,
      customPurposePlaceholder: t`Enter custom purpose`,
    }),
    [t],
  );

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t`Create Data Room`}</DialogTitle>
          <DialogDescription className="sr-only">
            {t`Enter a name and purpose for the new data room.`}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <DialogSection className="space-y-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t`Data Room Name`}</FormLabel>
                    <FormControl>
                      <Input
                        placeholder={t`Enter data room name`}
                        autoComplete="off"
                        disabled={form.formState.isSubmitting || isPending}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <DataroomPurposeField
                form={form}
                purpose={purpose}
                purposeType={purposeType}
                labels={labels}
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
                text={
                  form.formState.isSubmitting || isPending
                    ? t`Creating`
                    : t`Create`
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
