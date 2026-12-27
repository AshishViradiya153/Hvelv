"use client";

import { memo, useCallback, useMemo } from "react";
import { useLingui } from "@lingui/react/macro";
import { useFormContext, useWatch } from "react-hook-form";

import { Button } from "@hvelv/ui/components/button";
import { RefreshCcw } from "@hvelv/ui/components/icons";

import { FormGroup } from "@/components/common/forms/FormGroup";
import { ImageUploadField } from "@/components/common/forms/ImageUploadField";
import { InputField } from "@/components/common/forms/InputField";
import { TextareaField } from "@/components/common/forms/TextareaField";
import { ToggleField } from "@/components/common/forms/ToggleField";
import { featureToggle, type FeatureLock } from "@/features/billing";
import type { LinkSettingsValues } from "@/features/links/components/schemas/linkSettingsSchema";
import { getImageUrl } from "@/lib/storage/imageUrl";

import { MetaTagsPreview } from "./MetaTagsPreview";

interface MetaTagsGroupProps {
  disabled?: boolean | undefined;
  showPreview?: boolean | undefined;
  hideTitle?: boolean | undefined;
  collapsible?: boolean | undefined;
  uploadingMetaImage?: boolean | undefined;
  uploadingMetaFavicon?: boolean | undefined;
  organizationId?: string | undefined;
  organizationSlug?: string | undefined;
  mode?: "create" | "edit" | undefined;
  onUploadStateChange?:
    | ((field: "metaImage" | "metaFavicon", uploading: boolean) => void)
    | undefined;
  onDeleteImage?: ((imageUrl: string) => Promise<void>) | undefined;
  lock?: FeatureLock | undefined;
}

export const MetaTagsGroup = memo(function MetaTagsGroup({
  disabled = false,
  showPreview = true,
  hideTitle = false,
  collapsible = true,
  uploadingMetaImage = false,
  uploadingMetaFavicon = false,
  organizationId,
  organizationSlug,
  mode = "create",
  onUploadStateChange,
  onDeleteImage,
  lock,
}: MetaTagsGroupProps) {
  const { control } = useFormContext<LinkSettingsValues>();
  const { t } = useLingui();
  const meta = featureToggle(lock);
  const { setValue } = useFormContext();

  const enableCustomMetaTag = useWatch({
    control,
    name: "enableCustomMetaTag",
    defaultValue: false,
  });

  const metaTitle = useWatch({
    control,
    name: "metaTitle",
    defaultValue: "",
  });

  const metaDescription = useWatch({
    control,
    name: "metaDescription",
    defaultValue: "",
  });

  const metaImage = useWatch({
    control,
    name: "metaImage",
    defaultValue: "",
  });

  const previewImage = useMemo(() => {
    if (!metaImage || typeof metaImage !== "string") return undefined;
    return getImageUrl(metaImage) || metaImage;
  }, [metaImage]);

  const handleReset = useCallback(() => {
    setValue("metaTitle", "");
    setValue("metaDescription", "");
    setValue("metaImage", "");
    setValue("metaFavicon", "");
  }, [setValue]);

  const defaultPreviewTitle = t`Page Title`;
  const defaultPreviewDescription = t`Page description`;
  const previewTitle =
    typeof metaTitle === "string" && metaTitle.trim()
      ? metaTitle
      : defaultPreviewTitle;
  const previewDescription =
    typeof metaDescription === "string" && metaDescription.trim()
      ? metaDescription
      : defaultPreviewDescription;

  return (
    <FormGroup
      title={t`Custom Meta Tags`}
      description={t`Customize how the link appears when shared on social media`}
      hideTitle={hideTitle}
      collapsible={collapsible}
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex-1">
          <ToggleField
            control={control}
            name="enableCustomMetaTag"
            label={t`Enable Custom Meta Tags`}
            description={t`Override default meta tags for social sharing`}
            disabled={disabled || meta.disabled}
            thumbIcon={meta.thumbIcon}
            onCheckedChange={meta.onCheckedChange}
          />
        </div>
        {enableCustomMetaTag && (
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={handleReset}
            disabled={disabled}
            icon={<RefreshCcw className="h-4 w-4" />}
            className="shrink-0"
            tooltip={t`Reset Meta Tags`}
            aria-label={t`Reset Meta Tags`}
          />
        )}
      </div>
      {enableCustomMetaTag && (
        <div
          className={
            showPreview ? "grid gap-4 lg:grid-cols-[1fr_400px]" : "w-full"
          }
        >
          <div className="space-y-6">
            <InputField
              control={control}
              name="metaTitle"
              label={t`Meta Title`}
              placeholder={t`Enter meta title`}
              description={t`Title shown when the link is shared (recommended: 50-60 characters)`}
              disabled={disabled}
            />

            <TextareaField
              control={control}
              name="metaDescription"
              label={t`Meta Description`}
              placeholder={t`Enter meta description`}
              description={t`Description shown when the link is shared (recommended: 150-160 characters)`}
              disabled={disabled}
              rows={3}
            />

            <ImageUploadField
              control={control}
              name="metaImage"
              label={t`Meta Image`}
              description={t`Image shown when the link is shared on social media. Use JPG, PNG, or WebP format.`}
              recommendedWidth={1200}
              recommendedHeight={630}
              aspectRatio="1.91:1"
              maxSizeMB={4}
              allowUrlInput={false}
              disabled={disabled}
              uploading={uploadingMetaImage}
              organizationId={organizationId}
              organizationSlug={organizationSlug}
              imageType="metadata"
              imageSubtype="metaImage"
              mode={mode}
              onDeleteImage={onDeleteImage}
              onUploadStart={() => onUploadStateChange?.("metaImage", true)}
              onUploadComplete={() => onUploadStateChange?.("metaImage", false)}
              onUploadCancel={() => onUploadStateChange?.("metaImage", false)}
            />

            <ImageUploadField
              control={control}
              name="metaFavicon"
              label={t`Favicon`}
              description={t`Small icon shown next to the link. Use ICO, PNG, or SVG format.`}
              recommendedWidth={32}
              recommendedHeight={32}
              aspectRatio="1:1"
              maxSizeMB={2}
              accept="image/x-icon,image/png,image/svg+xml"
              allowUrlInput={false}
              disabled={disabled}
              objectFit="cover"
              fixedSize={{ width: 120, height: 60 }}
              uploading={uploadingMetaFavicon}
              organizationId={organizationId}
              organizationSlug={organizationSlug}
              imageType="metadata"
              imageSubtype="metaFavicon"
              mode={mode}
              onDeleteImage={onDeleteImage}
              onUploadStart={() => onUploadStateChange?.("metaFavicon", true)}
              onUploadComplete={() =>
                onUploadStateChange?.("metaFavicon", false)
              }
              onUploadCancel={() => onUploadStateChange?.("metaFavicon", false)}
            />
          </div>
          {showPreview && (
            <div className="sticky top-4 h-fit">
              <div className="bg-muted rounded-lg border p-4">
                <MetaTagsPreview
                  title={previewTitle}
                  description={previewDescription}
                  image={previewImage}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </FormGroup>
  );
});

/** Per-link embedding opt-in, off by default: the /embed viewer refuses to render when off. */
export const EmbedSettingsGroup = memo(function EmbedSettingsGroup({
  disabled = false,
  hideTitle = false,
  collapsible = true,
}: {
  disabled?: boolean | undefined;
  hideTitle?: boolean | undefined;
  collapsible?: boolean | undefined;
}) {
  const { control } = useFormContext<LinkSettingsValues>();
  const { t } = useLingui();

  return (
    <FormGroup
      title={t`Embedding`}
      description={t`Allow this link to be embedded on external websites with the embed code`}
      hideTitle={hideTitle}
      collapsible={collapsible}
    >
      <ToggleField
        control={control}
        name="enableEmbed"
        label={t`Enable embedding`}
        description={t`When off, the embed viewer shows an unavailable message instead of the content`}
        disabled={disabled}
      />
    </FormGroup>
  );
});
