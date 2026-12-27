"use client";

import { useEffect, useTransition } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";
import { Form } from "@hvelv/ui/components/form";
import { Upload } from "@hvelv/ui/components/icons";

import { ImageUploadField } from "@/components/common/forms/ImageUploadField";

interface AvatarUploadFieldProps {
  title: string;
  description?: string | undefined;
  onSubmit: (imageUrl: string) => Promise<{
    success: boolean;
    error?: string | undefined;
  }>;
  onDelete: (imageUrl: string) => Promise<void>;
  defaultValue?: string | undefined;
  organizationId: string;
  organizationSlug: string;
  maxSizeMB?: number | undefined;
  helpText?: string | undefined;
  disabled?: boolean | undefined;
  isLoading?: boolean | undefined;
}

export function AvatarUploadField({
  title,
  description,
  onSubmit,
  onDelete,
  defaultValue = "",
  organizationId,
  organizationSlug,
  maxSizeMB = 4,
  helpText,
  disabled = false,
  isLoading = false,
}: AvatarUploadFieldProps) {
  const { t } = useLingui();
  const [isPending, startTransition] = useTransition();

  const form = useForm<{ image: string }>({
    defaultValues: {
      image: defaultValue,
    },
  });

  const imageValue = useWatch({
    control: form.control,
    name: "image",
    defaultValue,
  });

  useEffect(() => {
    form.reset({
      image: defaultValue,
    });
  }, [defaultValue, form]);

  const hasImage = Boolean(imageValue && imageValue.trim());

  const handleUploadComplete = (url: string | null) => {
    if (!url) return;

    startTransition(async () => {
      try {
        const result = await onSubmit(url);
        if (result.success) {
          toast.success(t`Profile picture updated successfully`);
          form.setValue("image", url);
        } else {
          toast.error(result.error || t`Failed to update profile picture`);
        }
      } catch (error) {
        console.error("Error updating profile picture:", error);
        toast.error(t`Failed to update profile picture`);
      }
    });
  };

  return (
    <Card className="gap-0 p-0!">
      <CardHeader className="flex flex-col gap-0 border-b py-2!">
        <CardTitle className="text-base font-medium">{title}</CardTitle>
        {description && (
          <CardDescription className="text-xs">{description}</CardDescription>
        )}
      </CardHeader>
      <Form {...form}>
        <CardContent className="flex flex-col gap-y-2 border-b px-6 py-4 last:border-none">
          <div className="flex flex-col gap-2 md:grid md:grid-cols-12">
            <div className="col-span-4 flex flex-col gap-2">
              <span className="text-sm font-medium">{title}</span>
            </div>
            <div className="col-span-8 flex flex-col gap-1">
              <div className="flex items-center gap-6">
                <div
                  className="relative shrink-0"
                  aria-busy={isLoading || undefined}
                >
                  <ImageUploadField
                    control={form.control}
                    name="image"
                    label=""
                    maxSizeMB={maxSizeMB}
                    accept="image/png,image/jpeg,image/jpg,image/webp"
                    allowUrlInput={false}
                    objectFit="cover"
                    fixedSize={{ width: 96, height: 96 }}
                    organizationId={organizationId}
                    organizationSlug={organizationSlug}
                    imageType="profile"
                    imageSubtype="avatar"
                    mode="edit"
                    onDeleteImage={onDelete}
                    onUploadStart={() => {}}
                    onUploadComplete={handleUploadComplete}
                    onUploadCancel={() => {}}
                    disabled={disabled || isPending || isLoading}
                    className="p-0!"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  {hasImage ? (
                    <span className="text-muted-foreground text-sm">
                      <Trans>Click or drop to upload</Trans>
                    </span>
                  ) : (
                    <div className="flex items-center gap-2">
                      <Upload className="text-muted-foreground h-4 w-4" />
                      <span className="text-muted-foreground text-sm">
                        <Trans>Click or drop</Trans>
                      </span>
                    </div>
                  )}
                  {helpText && (
                    <p className="text-muted-foreground text-xs">{helpText}</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Form>
    </Card>
  );
}
