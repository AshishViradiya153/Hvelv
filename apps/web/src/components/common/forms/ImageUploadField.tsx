"use client";

import type { Control, FieldValues, Path } from "react-hook-form";

import { FormField } from "@hvelv/ui/components/form";

import { ImageUploadFieldInner } from "./ImageUploadFieldInner";

export interface ImageUploadFieldProps<
  TFieldValues extends FieldValues = FieldValues,
> {
  control: Control<TFieldValues>;
  name: Path<TFieldValues>;
  label: string;
  description?: string | undefined;
  tooltip?: string | undefined;
  tooltipImageName?: string | undefined;
  disabled?: boolean | undefined;
  accept?: string | undefined;
  maxSizeMB?: number | undefined;
  recommendedWidth?: number | undefined;
  recommendedHeight?: number | undefined;
  aspectRatio?: string | undefined;
  className?: string | undefined;
  fixedSize?: { width: number; height: number } | undefined;
  allowUrlInput?: boolean | undefined;
  objectFit?: "contain" | "cover" | undefined;
  uploading?: boolean | undefined;
  onUploadStart?: (() => void) | undefined;
  onUploadComplete?: ((url: string | null) => void) | undefined;
  onUploadCancel?: (() => void) | undefined;
  organizationId?: string | undefined;
  organizationSlug?: string | undefined;
  imageType?: "metadata" | "profile" | undefined;
  imageSubtype?:
    "metaImage" | "metaFavicon" | "avatar" | "logo" | "banner" | undefined;
  mode?: "create" | "edit" | undefined;
  onDeleteImage?: ((imageUrl: string) => Promise<void>) | undefined;
}

export function ImageUploadField<
  TFieldValues extends FieldValues = FieldValues,
>({
  tooltip,
  description,
  tooltipImageName,
  ...props
}: ImageUploadFieldProps<TFieldValues>) {
  return (
    <FormField
      control={props.control}
      name={props.name}
      render={({ field }) => {
        const fieldValue = (field.value as string | undefined) || undefined;

        return (
          <ImageUploadFieldInner
            {...props}
            tooltip={tooltip}
            description={description}
            tooltipImageName={tooltipImageName}
            fieldValue={fieldValue}
            onValueChange={field.onChange}
          />
        );
      }}
    />
  );
}
