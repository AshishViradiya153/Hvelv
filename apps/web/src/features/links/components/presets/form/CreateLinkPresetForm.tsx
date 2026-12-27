"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLingui } from "@lingui/react/macro";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { Button } from "@hvelv/ui/components/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { TagMultiSelect } from "@hvelv/ui/components/tagMultiSelect";

import { FormGroup } from "@/components/common/forms/FormGroup";
import { InputField } from "@/components/common/forms/InputField";
import {
  clampLinkFeatures,
  useAdvancedGate,
  usePlanResourceGate,
} from "@/features/billing";
import type { AgreementOption } from "@/features/content";
import type { LinkPresetDetails } from "@/features/content/server";
import { useWatermarkOptions } from "@/features/documents";
import { BrandKitSelect } from "@/features/links/components/fields/BrandKitSelect";
import useLinkPresets from "@/features/links/hooks/useLinkPresets";
import { useBrandKits, useOrganization } from "@/features/organization";
import {
  applyLeanPresetCreated,
  applyLeanPresetUpdated,
} from "@/features/sharing";
import { useCreateTagOption } from "@/features/tags";
import { pickDefaultBrandKitId } from "@/features/viewer";
import { useLocalStorageQuery } from "@/hooks/query/useLocalStorage";
import { createLinkPreset, updateLinkPreset } from "@/lib/actions/linkPreset";
import { invalidateOrgUrls } from "@/lib/query/invalidation";
import { orgSettingsUrl } from "@/lib/utils/routes/settingsRoutes";

import { AccessControlGroup } from "../access/AccessControlGroup";
import { AccessListsGroup } from "../access/AccessListsGroup";
import { ScreenFencingGroup } from "../access/ScreenFencingGroup";
import { SecurityGroup } from "../access/SecurityGroup";
import { AgreementGroup } from "../content/AgreementGroup";
import { DataroomUploadGroup } from "../content/DataroomUploadGroup";
import { ExpirationGroup } from "../content/ExpirationGroup";
import { IndexFileGroup } from "../content/IndexFileGroup";
import { MediaPlayerSettingsGroup } from "../content/MediaPlayerSettingsGroup";
import { MetaTagsGroup } from "../content/MetaTagsGroup";
import { ViewingOptionsGroup } from "../content/ViewingOptionsGroup";
import { WatermarkGroup } from "../watermarks/WatermarkGroup";
import { createLinkPresetSchema } from "./CreateLinkPresetForm.schema";

type LinkPresetValues = z.infer<ReturnType<typeof createLinkPresetSchema>>;

function buildPresetFormValues(
  linkPreset?: LinkPresetDetails | null,
  defaultBrandKitId = "",
): LinkPresetValues {
  const wm = linkPreset?.watermarkConfig;
  return {
    name: linkPreset?.name || "",
    tagIds: linkPreset?.tagIds ?? [],
    emailProtected: linkPreset?.emailProtected ?? true,
    emailAuthenticated: linkPreset?.emailAuthenticated ?? false,
    allowDownload: linkPreset?.allowDownload ?? false,
    enableNotification: linkPreset?.enableNotification ?? false,
    enablePassword: linkPreset?.enablePassword ?? false,
    // Only a hash is stored; empty keeps the existing password on save.
    password: "",
    enableScreenshotProtection: linkPreset?.enableScreenshotProtection ?? false,
    enableScreenFencing: linkPreset?.enableScreenFencing ?? false,
    enableSearch: linkPreset?.enableSearch ?? false,
    expiresAt: linkPreset?.expiresAt
      ? new Date(linkPreset.expiresAt).toISOString()
      : undefined,
    enableAllowList: linkPreset?.enableAllowList ?? false,
    allowList: linkPreset?.allowList.join(", ") || "",
    enableDenyList: linkPreset?.enableDenyList ?? false,
    denyList: linkPreset?.denyList.join(", ") || "",
    enableCustomMetaTag: linkPreset?.enableCustomMetaTag ?? false,
    // Embedding is a per-link opt-in, never inherited from a preset.
    enableEmbed: false,
    metaTitle: linkPreset?.metaTitle || "",
    metaDescription: linkPreset?.metaDescription || "",
    metaImage: linkPreset?.metaImage || "",
    metaFavicon: linkPreset?.metaFavicon || "",
    enableAgreement: linkPreset?.enableAgreement ?? false,
    agreementId: linkPreset?.agreementId || undefined,
    viewerUploadEnabled: linkPreset?.viewerUploadEnabled ?? false,
    enableIndexFile: linkPreset?.enableIndexFile ?? false,
    enableWatermark: linkPreset?.enableWatermark ?? false,
    watermarkConfigId: linkPreset?.watermarkConfigId || "",
    watermarkText: wm?.text || "",
    watermarkImage: wm?.image,
    watermarkIsTiled: wm?.isTiled ?? false,
    watermarkPosition: wm?.position || "center",
    watermarkRotation: wm?.rotation ?? 45,
    watermarkColor: wm?.color || "#000000",
    watermarkFontSize: wm?.fontSize || 12,
    watermarkOpacity: wm?.opacity ?? 0.5,
    watermarkFontFamily:
      (wm?.fontFamily as LinkPresetValues["watermarkFontFamily"]) ||
      "helvetica",
    watermarkApplyOn: wm?.applyOn || "both",
    enableCustomFields: linkPreset?.enableCustomFields ?? false,
    customFields: linkPreset?.customFields ?? [],
    pauseWhenMuted: linkPreset?.pauseWhenMuted ?? false,
    disablePlaybackSpeedChange: linkPreset?.disablePlaybackSpeedChange ?? false,
    disableFastForward: linkPreset?.disableFastForward ?? false,
    brandKitId: linkPreset?.brandKitId?.trim() || defaultBrandKitId,
  };
}

interface LinkPresetFormProps {
  organizationSlug: string;
  linkPreset?: LinkPresetDetails | null | undefined;
  mode?: "create" | "edit" | undefined;
  agreements: AgreementOption[];
  isLoading?: boolean | undefined;
}

export function CreateLinkPresetForm({
  organizationSlug,
  linkPreset,
  mode = "create",
  agreements,
  isLoading = false,
}: LinkPresetFormProps) {
  const { t, i18n } = useLingui();
  const translate = msgTr(i18n);
  const linkPresetSchema = useMemo(
    () =>
      createLinkPresetSchema(translate, {
        keepExistingPassword: mode === "edit",
      }),
    [translate, mode],
  );
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { organization } = useOrganization({ organizationSlug });
  const organizationId = organization?.id;
  const { brandKits } = useBrandKits({
    organizationSlug,
    organizationId,
  });
  const defaultBrandKitId = useMemo(
    () => pickDefaultBrandKitId(brandKits),
    [brandKits],
  );
  const isCreate = mode === "create";
  const { total: presetsTotal, isPending: presetsIsPending } = useLinkPresets({
    organizationSlug,
    organizationId,
    enabled: isCreate,
  });
  const { atCapacity, dataReady, showLimit, LimitDialog } = usePlanResourceGate(
    {
      organizationSlug,
      resource: "linkPresets",
      count: presetsTotal,
      countIsPending: presetsIsPending,
      enabled: isCreate,
    },
  );
  const gate = useAdvancedGate(organizationSlug, "indexFile");
  const notifyLock = gate.feature("linkNotify");
  const emailAuthenticatedLock = gate.feature("emailAuthenticated");
  const secureLock = gate.feature("linkSecure");
  const screenFencingLock = gate.feature("screenFencing");
  const collectLock = gate.feature("collect");
  const ndaLock = gate.feature("oneClickNda");
  const indexLock = gate.feature("indexFile");
  const searchLock = gate.feature("documentSearch");
  const [uploadingMetaImage, setUploadingMetaImage] = useState(false);
  const [uploadingMetaFavicon, setUploadingMetaFavicon] = useState(false);

  const {
    tagOptions,
    handleCreateTag,
    LimitDialog: TagLimitDialog,
  } = useCreateTagOption(organizationSlug, organization?.id ?? "");

  const watermarkConfigs = useWatermarkOptions(
    organizationSlug,
    organizationId,
  );

  const [isMinimalView] = useLocalStorageQuery<boolean>("minimal-view", true);

  const form = useForm<LinkPresetValues>({
    resolver: zodResolver(linkPresetSchema),
    defaultValues: clampLinkFeatures<LinkPresetValues>(
      buildPresetFormValues(
        linkPreset,
        mode === "create" ? defaultBrandKitId : "",
      ),
      gate.isLocked,
    ),
    mode: "onSubmit",
    reValidateMode: "onBlur",
  });

  useEffect(() => {
    if (!linkPreset) return;
    form.reset(
      clampLinkFeatures<LinkPresetValues>(
        buildPresetFormValues(linkPreset),
        gate.isLocked,
      ),
    );
  }, [gate.dataReady, gate.isLocked, linkPreset, form]);

  useEffect(() => {
    if (!isCreate || !defaultBrandKitId) return;
    const live = form.getValues("brandKitId") || "";
    if (live) return;
    form.setValue("brandKitId", defaultBrandKitId, { shouldDirty: false });
  }, [isCreate, defaultBrandKitId, form]);

  const [presetAgreementEnabled, presetAgreementId] = form.watch([
    "enableAgreement",
    "agreementId",
  ]);
  const showAgreementIssue =
    presetAgreementEnabled &&
    presetAgreementId &&
    !agreements.some((agreement) => agreement.id === presetAgreementId);

  const onSubmit = async (data: LinkPresetValues) => {
    if (isSubmitting) return;
    if (!gate.dataReady) return;
    if (isCreate) {
      if (!dataReady) return;
      if (atCapacity) {
        showLimit();
        return;
      }
    }

    if (!organization?.id) {
      toast.error(t`Organization is required`);
      return;
    }

    setIsSubmitting(true);
    try {
      const clamped = clampLinkFeatures({ ...data }, gate.isLocked);
      const actionParams = {
        organizationId: organization.id,
        name: clamped.name,
        tagIds: clamped.tagIds,
        emailProtected: clamped.emailProtected,
        emailAuthenticated: clamped.emailAuthenticated,
        allowDownload: clamped.allowDownload,
        enableNotification: clamped.enableNotification,
        enablePassword: clamped.enablePassword,
        password:
          clamped.enablePassword && clamped.password
            ? clamped.password
            : undefined,
        enableScreenshotProtection: clamped.enableScreenshotProtection,
        enableScreenFencing: clamped.enableScreenFencing,
        enableSearch: clamped.enableSearch,
        expiresAt: clamped.expiresAt || null,
        enableAllowList: clamped.enableAllowList,
        allowList:
          clamped.enableAllowList && clamped.allowList?.trim()
            ? clamped.allowList
            : undefined,
        enableDenyList: clamped.enableDenyList,
        denyList:
          clamped.enableDenyList && clamped.denyList?.trim()
            ? clamped.denyList
            : undefined,
        enableCustomMetaTag: clamped.enableCustomMetaTag,
        metaTitle:
          clamped.enableCustomMetaTag && clamped.metaTitle?.trim()
            ? clamped.metaTitle
            : undefined,
        metaDescription:
          clamped.enableCustomMetaTag && clamped.metaDescription?.trim()
            ? clamped.metaDescription
            : undefined,
        metaImage:
          clamped.enableCustomMetaTag && clamped.metaImage?.trim()
            ? clamped.metaImage
            : undefined,
        metaFavicon:
          clamped.enableCustomMetaTag && clamped.metaFavicon?.trim()
            ? clamped.metaFavicon
            : undefined,
        enableAgreement: clamped.enableAgreement,
        agreementId:
          clamped.enableAgreement && clamped.agreementId
            ? clamped.agreementId
            : undefined,
        viewerUploadEnabled: clamped.viewerUploadEnabled,
        enableIndexFile: clamped.enableIndexFile,
        enableWatermark: clamped.enableWatermark,
        watermarkConfigId:
          clamped.enableWatermark && clamped.watermarkConfigId?.trim()
            ? clamped.watermarkConfigId
            : undefined,
        watermarkText:
          clamped.enableWatermark && clamped.watermarkText?.trim()
            ? clamped.watermarkText
            : undefined,
        watermarkImage: clamped.enableWatermark
          ? clamped.watermarkImage
          : undefined,
        watermarkIsTiled: clamped.enableWatermark
          ? clamped.watermarkIsTiled
          : undefined,
        watermarkPosition: clamped.enableWatermark
          ? clamped.watermarkPosition
          : undefined,
        watermarkRotation: clamped.enableWatermark
          ? clamped.watermarkRotation
          : undefined,
        watermarkColor: clamped.enableWatermark
          ? clamped.watermarkColor
          : undefined,
        watermarkFontSize: clamped.enableWatermark
          ? clamped.watermarkFontSize
          : undefined,
        watermarkOpacity: clamped.enableWatermark
          ? clamped.watermarkOpacity
          : undefined,
        watermarkFontFamily: clamped.enableWatermark
          ? clamped.watermarkFontFamily
          : undefined,
        watermarkApplyOn: clamped.enableWatermark
          ? clamped.watermarkApplyOn
          : undefined,
        enableCustomFields: clamped.enableCustomFields,
        customFields:
          clamped.enableCustomFields &&
          clamped.customFields &&
          clamped.customFields.length > 0
            ? clamped.customFields
            : undefined,
        pauseWhenMuted: clamped.pauseWhenMuted,
        disablePlaybackSpeedChange: clamped.disablePlaybackSpeedChange,
        disableFastForward: clamped.disableFastForward,
        brandKitId: clamped.brandKitId?.trim()
          ? clamped.brandKitId.trim()
          : null,
      };

      const result =
        mode === "edit" && linkPreset
          ? await updateLinkPreset({
              id: linkPreset.id,
              ...actionParams,
            })
          : await createLinkPreset(actionParams);

      if (!result.success) {
        toast.error(
          result.error ||
            (mode === "edit"
              ? t`Failed to update link preset`
              : t`Failed to create link preset`),
        );
        return;
      }

      toast.success(
        mode === "edit"
          ? t`Link preset updated successfully`
          : t`Link preset created successfully`,
      );

      const warning = result.warning;
      if (warning) {
        toast.warning(warning);
      }

      if (mode === "edit") {
        await applyLeanPresetUpdated(organizationSlug, organization.id, {
          id: result.data.id,
          name: result.data.name,
        });
        await invalidateOrgUrls(
          [`/api/v1/link-presets/${result.data.id}`, "/api/v1/link-presets"],
          organizationSlug,
        );
      } else {
        await applyLeanPresetCreated(organizationSlug, organization.id, {
          id: result.data.id,
          name: result.data.name,
        });
      }

      router.push(orgSettingsUrl(organizationSlug, "linkpreset"));
    } catch {
      toast.error(
        mode === "edit"
          ? t`Failed to update link preset`
          : t`Failed to create link preset`,
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(
          onSubmit as Parameters<typeof form.handleSubmit>[0],
        )}
        className="space-y-2"
      >
        <fieldset
          disabled={isLoading}
          aria-busy={isLoading}
          className="m-0 min-w-0 space-y-2 border-0 p-0"
        >
          <FormGroup
            title={t`Basic Information`}
            description={t`Name your link preset`}
            hideTitle={isMinimalView}
          >
            <InputField<LinkPresetValues>
              control={form.control}
              name="name"
              label={t`Preset Name`}
              placeholder={t`e.g., Public Share, Secure Document`}
              description={t`A descriptive name for this preset`}
            />
            <FormField
              control={form.control}
              name="tagIds"
              render={({ field }) => (
                <FormItem className="w-full">
                  <FormLabel>{t`Default Tags`}</FormLabel>
                  <FormControl>
                    <TagMultiSelect
                      options={tagOptions}
                      value={field.value || []}
                      onValueChange={field.onChange}
                      placeholder={t`Select tags (optional)`}
                      disabled={isSubmitting}
                      searchPlaceholder={t`Search or add tags...`}
                      onCreateTag={handleCreateTag}
                      noTagsFoundLabel={t`No tags found.`}
                      noTagsYetLabel={t`No tags yet.`}
                      noTagsYetHint={t`Type a name above or choose Create tag.`}
                      createTagLabel={t`Create tag`}
                      creatingLabel={t`Creating`}
                      createTagWithNameLabel={(name) => t`Create "${name}"`}
                    />
                  </FormControl>
                  <FormMessage />
                  <p className="text-muted-foreground text-xs">
                    {t`Applied to links created with this preset unless tags are already set.`}
                  </p>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="brandKitId"
              render={({ field }) => (
                <FormItem className="w-full">
                  <div className="flex items-center justify-between">
                    <FormLabel>{t`Brand Kit`}</FormLabel>
                    <a
                      href={orgSettingsUrl(organizationSlug, "brand-kits")}
                      className="text-primary hover:text-primary/80 text-xs underline"
                    >
                      {t`Manage`}
                    </a>
                  </div>
                  <BrandKitSelect
                    value={field.value}
                    onChange={field.onChange}
                    brandKits={brandKits}
                    disabled={isSubmitting}
                  />
                  <FormMessage />
                  <p className="text-muted-foreground text-xs">
                    {t`Applied to links created with this preset. Viewers see this branding on auth and share pages.`}
                  </p>
                </FormItem>
              )}
            />
          </FormGroup>

          <AccessControlGroup
            hideTitle={isMinimalView}
            allowDownloadInfoMode="preset"
            notificationInfoMode="preset"
            lock={notifyLock}
            emailAuthenticatedLock={emailAuthenticatedLock}
          />

          <AccessListsGroup hideTitle={isMinimalView} lock={secureLock} />

          <SecurityGroup
            hideTitle={isMinimalView}
            isEditing={mode === "edit"}
            lock={secureLock}
          />

          <ScreenFencingGroup
            hideTitle={isMinimalView}
            lock={screenFencingLock}
          />

          <ViewingOptionsGroup hideTitle={isMinimalView} lock={searchLock} />

          <ExpirationGroup hideTitle={isMinimalView} lock={notifyLock} />

          {showAgreementIssue ? (
            <div className="border-warning/40 bg-warning/10 rounded-md border px-3 py-2 text-sm">
              <p>{t`The selected agreement is no longer available. Pick another agreement or disable it.`}</p>
              <button
                type="button"
                className="text-primary text-xs underline"
                onClick={() =>
                  form.setValue("enableAgreement", false, {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
              >
                {t`Disable agreement`}
              </button>
            </div>
          ) : null}

          <AgreementGroup
            agreements={agreements}
            organizationSlug={organizationSlug}
            hideTitle={isMinimalView}
            lock={ndaLock}
          />

          <IndexFileGroup
            lock={indexLock}
            disabled={isSubmitting}
            hideTitle={isMinimalView}
            description={t`Allow viewers to download the dataroom index (Excel/CSV/JSON) when this preset is used on a dataroom link.`}
          />

          <DataroomUploadGroup
            lock={collectLock}
            disabled={isSubmitting}
            hideTitle={isMinimalView}
          />

          <MetaTagsGroup
            hideTitle={isMinimalView}
            uploadingMetaImage={uploadingMetaImage}
            uploadingMetaFavicon={uploadingMetaFavicon}
            organizationId={organization?.id}
            organizationSlug={organizationSlug}
            mode={mode}
            lock={notifyLock}
            onUploadStateChange={(field, uploading) => {
              if (field === "metaImage") {
                setUploadingMetaImage(uploading);
              } else {
                setUploadingMetaFavicon(uploading);
              }
            }}
          />

          <WatermarkGroup
            watermarkConfigs={watermarkConfigs}
            organizationSlug={organizationSlug}
            hideTitle={isMinimalView}
            lock={secureLock}
          />

          <MediaPlayerSettingsGroup hideTitle={isMinimalView} />

          <div className="flex justify-end gap-2 border-t pt-4 pb-6">
            <Button
              type="button"
              variant="outline"
              onClick={() => router.back()}
              disabled={isSubmitting}
              text={t`Cancel`}
            />
            <Button
              type="submit"
              disabled={
                isSubmitting ||
                uploadingMetaImage ||
                uploadingMetaFavicon ||
                !gate.dataReady ||
                (isCreate && !dataReady)
              }
              loading={
                isSubmitting || uploadingMetaImage || uploadingMetaFavicon
              }
              text={
                uploadingMetaImage || uploadingMetaFavicon
                  ? t`Uploading images...`
                  : isSubmitting
                    ? mode === "edit"
                      ? t`Updating`
                      : t`Creating`
                    : mode === "edit"
                      ? t`Update Link Preset`
                      : atCapacity
                        ? t`Upgrade to create`
                        : t`Create`
              }
              onClick={
                isCreate && atCapacity
                  ? (e) => {
                      e.preventDefault();
                      showLimit();
                    }
                  : undefined
              }
            />
          </div>
        </fieldset>
      </form>
      {LimitDialog}
      {TagLimitDialog}
      {gate.LimitDialog}
    </Form>
  );
}
