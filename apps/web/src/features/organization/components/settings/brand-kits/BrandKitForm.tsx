"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLingui } from "@lingui/react/macro";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@hvelv/ui/components/button";
import { DataroomCover } from "@hvelv/ui/components/dataroomCover";
import { Form } from "@hvelv/ui/components/form";
import { cn } from "@hvelv/ui/lib/utils";

import { InputField } from "@/components/common/forms/InputField";
import { ToggleField } from "@/components/common/forms/ToggleField";
import { PowerIcon, useAdvancedGate } from "@/features/billing";
import type { BrandKitDetails } from "@/features/content/server";
import { ORG_BRAND_ICON_SIZE } from "@/features/organization/components/OrgBrandLockup";
import { OrgIcon } from "@/features/organization/components/OrgIcon";
import { OrgIconPicker } from "@/features/organization/components/OrgIconPicker";
import { useOrg } from "@/features/organization/hooks/org/directory/useOrg";
import {
  parseOrgIcon,
  serializeOrgIcon,
  type Icon,
} from "@/features/organization/shared/utils/orgIcon.ts";
import { BANNER_PRESETS, resolveBannerDisplayUrl } from "@/features/viewer";
import { useUploadImage } from "@/hooks/upload/useUploadImage";
import { createBrandKit, updateBrandKit } from "@/lib/actions/brandKit";
import { invalidateOrgBrandKits } from "@/lib/query/invalidation";
import { isHostedImageUrl } from "@/lib/storage/hostedImageUrl";
import { fileToDataUrl } from "@/lib/utils/file/fileToDataUrl";
import { orgSettingsUrl } from "@/lib/utils/routes/settingsRoutes";

import {
  brandKitFormSchema,
  DEFAULT_BRAND_KIT_VALUES,
  type BrandKitValues,
} from "./brandKitFormSchema";
import { BrandKitPreview } from "./BrandKitPreview";

interface BrandKitFormProps {
  organizationSlug: string;
  brandKit?: BrandKitDetails | null | undefined;
  mode?: "create" | "edit" | undefined;
  showPreview?: boolean | undefined;
  isLoading?: boolean | undefined;
}

const LAYOUTS = ["GALLERY", "TABLE"] as const;

const APPEARANCE_MODES = ["LIGHT", "DARK", "SYSTEM"] as const;

function LayoutTile({
  layout,
  active,
  label,
  onSelect,
  locked = false,
}: {
  layout: (typeof LAYOUTS)[number];
  active: boolean;
  label: string;
  onSelect: () => void;
  locked?: boolean | undefined;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={cn(
        "flex flex-col gap-2 rounded-lg border p-2 text-left transition-colors",
        active
          ? "border-foreground bg-muted/60 ring-foreground/20 ring-2"
          : "border-border hover:bg-muted/40",
      )}
    >
      <div className="bg-background border-border dark:border-border flex h-16 w-full items-center justify-center overflow-hidden rounded-md border">
        {layout === "TABLE" ? (
          <div className="flex w-[85%] flex-col gap-1">
            <div className="grid grid-cols-3 gap-1">
              <div className="bg-muted-foreground/25 dark:bg-muted-foreground/40 h-1.5 rounded" />
              <div className="bg-muted-foreground/25 dark:bg-muted-foreground/40 h-1.5 rounded" />
              <div className="bg-muted-foreground/25 dark:bg-muted-foreground/40 h-1.5 rounded" />
            </div>
            {[0, 1, 2].map((i) => (
              <div key={i} className="grid grid-cols-3 gap-1">
                <div className="bg-muted dark:bg-muted h-1 rounded" />
                <div className="bg-muted dark:bg-muted h-1 rounded" />
                <div className="bg-muted dark:bg-muted h-1 rounded" />
              </div>
            ))}
          </div>
        ) : null}
        {layout === "GALLERY" ? (
          <div className="grid w-[80%] grid-cols-3 gap-1">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="bg-muted dark:bg-muted aspect-square rounded"
              />
            ))}
          </div>
        ) : null}
      </div>
      <span className="flex items-center gap-1">
        <span
          className={cn(
            "text-xs font-medium",
            active ? "text-foreground" : "text-muted-foreground",
          )}
        >
          {label}
        </span>
        {locked ? <PowerIcon className="text-primary! size-2.5!" /> : null}
      </span>
    </button>
  );
}

function AppearanceTile({
  appearanceMode,
  active,
  label,
  description,
  onSelect,
}: {
  appearanceMode: (typeof APPEARANCE_MODES)[number];
  active: boolean;
  label: string;
  description: string;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={cn(
        "flex items-center gap-2.5 rounded-lg border p-2 text-left transition-colors",
        active
          ? "border-foreground bg-muted/60 ring-foreground/20 ring-2"
          : "border-border hover:bg-muted/40",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md border",
          appearanceMode === "LIGHT" &&
            "light border-border bg-background text-foreground",
          appearanceMode === "DARK" &&
            "dark border-border bg-background text-foreground",
          appearanceMode === "SYSTEM" &&
            "border-border from-background to-foreground text-muted-foreground bg-linear-to-r from-50% to-50%",
        )}
      >
        {appearanceMode === "LIGHT" ? (
          <svg
            viewBox="0 0 16 16"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <circle cx="8" cy="8" r="3.2" />
            <path
              d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1"
              strokeLinecap="round"
            />
          </svg>
        ) : appearanceMode === "DARK" ? (
          <svg viewBox="0 0 16 16" className="h-4 w-4" fill="currentColor">
            <path d="M13.2 9.8A6 6 0 0 1 6.2 2.8a6 6 0 1 0 7 7Z" />
          </svg>
        ) : (
          <svg
            viewBox="0 0 16 16"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <rect x="2" y="3" width="12" height="8" rx="1.5" />
            <path d="M6 13h4" strokeLinecap="round" />
          </svg>
        )}
      </span>
      <span className="min-w-0">
        <span
          className={cn(
            "block text-xs font-medium",
            active ? "text-foreground" : "text-muted-foreground",
          )}
        >
          {label}
        </span>
        <span className="text-muted-foreground block truncate text-xs">
          {description}
        </span>
      </span>
    </button>
  );
}

export function BrandKitForm({
  organizationSlug,
  brandKit,
  mode = "create",
  showPreview = false,
  isLoading = false,
}: BrandKitFormProps) {
  const { t } = useLingui();
  const router = useRouter();
  const { organizationId, organization } = useOrg();
  const layoutGate = useAdvancedGate(organizationSlug, "datarooms");
  const layoutLock = layoutGate.feature("datarooms");
  const { uploadImage } = useUploadImage();
  const [isPending, startTransition] = useTransition();
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [logoPickerOpen, setLogoPickerOpen] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);

  const orgName = organization?.name.trim() || t`Workspace`;

  useEffect(() => {
    if (!showPreview) return;
    previewRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }, [showPreview]);

  const schema = useMemo(() => brandKitFormSchema(t), [t]);

  const form = useForm<BrandKitValues>({
    resolver: zodResolver(schema),
    defaultValues:
      mode === "edit" && brandKit
        ? {
            name: brandKit.name,
            logo: brandKit.logo ?? "",
            logoClickUrl: brandKit.logoClickUrl ?? "",
            banner: brandKit.banner ?? "",
            authTitle: brandKit.authTitle ?? "",
            dataroomContentLayout: brandKit.dataroomContentLayout,
            appearanceMode: brandKit.appearanceMode,
            showBanner: brandKit.showBanner,
            showFolderTree: brandKit.showFolderTree,
            showLastUpdatedDate: brandKit.showLastUpdatedDate,
            isDefault: brandKit.isDefault,
          }
        : DEFAULT_BRAND_KIT_VALUES,
    mode: "onChange",
  });

  const values = useWatch({ control: form.control }) as BrandKitValues;

  const bannerDisplayUrl = useMemo(() => {
    return resolveBannerDisplayUrl(values.banner);
  }, [values.banner]);

  const logoIcon = useMemo(
    () => parseOrgIcon(values.logo, values.name.trim() || orgName),
    [values.logo, values.name, orgName],
  );

  const invalidateBrandKitQueries = async () => {
    await invalidateOrgBrandKits(organizationSlug);
  };

  const handleBannerUpload = useCallback(
    async (file: File) => {
      if (!organizationId) {
        toast.error(t`Organization is required`);
        return;
      }
      setUploadingBanner(true);
      try {
        const dataUrl = await fileToDataUrl(file);
        const url = await uploadImage({
          imageSource: dataUrl,
          organizationId,
          organizationSlug,
          imageType: "metadata",
          imageSubtype: "banner",
        });
        if (url) {
          form.setValue("banner", url, {
            shouldDirty: true,
            shouldValidate: true,
          });
        } else {
          toast.error(t`Failed to upload banner`);
        }
      } catch {
        toast.error(t`Failed to upload banner`);
      } finally {
        setUploadingBanner(false);
      }
    },
    [form, organizationId, organizationSlug, t, uploadImage],
  );

  const resolvePersistableIcon = useCallback(
    async (nextIcon: Icon): Promise<Icon> => {
      if (nextIcon.type !== "url") {
        return nextIcon;
      }

      const imageSource = nextIcon.src.trim();
      if (!imageSource) {
        throw new Error(t`Logo is empty`);
      }

      if (isHostedImageUrl(imageSource)) {
        return { type: "url", src: imageSource };
      }

      if (
        imageSource.startsWith("https://") ||
        imageSource.startsWith("http://")
      ) {
        return { type: "url", src: imageSource };
      }

      if (!imageSource.startsWith("data:image/")) {
        throw new Error(t`Unsupported logo image`);
      }

      if (!organizationId) {
        throw new Error(t`Organization is required`);
      }

      const uploadedUrl = await uploadImage({
        imageSource,
        organizationId,
        organizationSlug,
        imageType: "metadata",
        imageSubtype: "logo",
      });

      if (!uploadedUrl || !isHostedImageUrl(uploadedUrl)) {
        throw new Error(t`Failed to upload logo`);
      }

      return { type: "url", src: uploadedUrl };
    },
    [organizationId, organizationSlug, t, uploadImage],
  );

  const handleLogoSelect = useCallback(
    async (nextIcon: Icon) => {
      setUploadingLogo(true);
      try {
        const iconToSave = await resolvePersistableIcon(nextIcon);
        const serialized = serializeOrgIcon(iconToSave) ?? "";
        form.setValue("logo", serialized, {
          shouldDirty: true,
          shouldValidate: true,
        });
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : t`Failed to update logo`,
        );
      } finally {
        setUploadingLogo(false);
      }
    },
    [form, resolvePersistableIcon, t],
  );

  const handleLogoRemove = useCallback(() => {
    form.setValue("logo", "", { shouldDirty: true, shouldValidate: true });
  }, [form]);

  const onSubmit = form.handleSubmit((data) => {
    if (!organizationId) {
      toast.error(t`Organization is required`);
      return;
    }
    if (uploadingLogo || uploadingBanner) {
      toast.error(t`Wait for image uploads to finish`);
      return;
    }

    startTransition(async () => {
      const payload = {
        organizationId,
        name: data.name,
        logo: data.logo || null,
        logoClickUrl: data.logoClickUrl || null,
        banner: data.banner || null,
        authTitle: data.authTitle || null,
        dataroomContentLayout: data.dataroomContentLayout,
        appearanceMode: data.appearanceMode,
        showBanner: data.showBanner,
        showFolderTree: data.showFolderTree,
        showLastUpdatedDate: data.showLastUpdatedDate,
        isDefault: data.isDefault,
      };

      const result =
        mode === "edit" && brandKit
          ? await updateBrandKit({ id: brandKit.id, ...payload })
          : await createBrandKit(payload);

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      toast.success(
        mode === "edit" ? t`Brand kit updated` : t`Brand kit created`,
      );
      await invalidateBrandKitQueries();
      router.push(orgSettingsUrl(organizationSlug, "brand-kits"));
    });
  });

  const busy = isPending || uploadingLogo || uploadingBanner || isLoading;

  const formFields = (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-sm font-medium">{t`Banner`}</p>
          <ToggleField
            control={form.control}
            name="showBanner"
            label={t`Show`}
            className="mt-0!"
          />
        </div>
        <DataroomCover
          url={bannerDisplayUrl}
          uploading={uploadingBanner}
          presets={BANNER_PRESETS}
          onUpload={handleBannerUpload}
          onSelect={(url) =>
            form.setValue("banner", url, {
              shouldDirty: true,
              shouldValidate: true,
            })
          }
          onRemove={() =>
            form.setValue("banner", "", {
              shouldDirty: true,
              shouldValidate: true,
            })
          }
          alt={t`Brand kit banner`}
          className="rounded-lg"
        />
        <p className="text-muted-foreground text-xs">
          {t`Wide images work best (1600×400 or similar). Center is kept on all screens. Leave empty to show the dotted cover.`}
        </p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_220px]">
        <div className="space-y-4">
          <InputField
            control={form.control}
            name="name"
            label={t`Brand name`}
            placeholder={t`Acme Fundraise`}
          />

          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium">{t`Brand logo`}</p>
              <p className="text-muted-foreground text-xs">
                {t`Emoji, upload, or paste a link.`}
              </p>
            </div>
            <OrgIconPicker
              disabled={busy}
              open={logoPickerOpen}
              onOpenChange={setLogoPickerOpen}
              onSelect={handleLogoSelect}
              onRemove={handleLogoRemove}
            >
              <OrgIcon
                name={values.name.trim() || orgName}
                icon={logoIcon}
                size={ORG_BRAND_ICON_SIZE}
              />
            </OrgIconPicker>
          </div>

          <InputField
            control={form.control}
            name="logoClickUrl"
            label={t`Logo click URL`}
            placeholder="https://acme.com"
          />

          <InputField
            control={form.control}
            name="authTitle"
            label={t`Auth title`}
            placeholder={t`Required your action to continue`}
            maxLength={120}
          />

          <ToggleField
            control={form.control}
            name="showFolderTree"
            label={t`Show folder tree`}
          />
          <ToggleField
            control={form.control}
            name="showLastUpdatedDate"
            label={t`Show last updated`}
            description={t`Show last updated dates on files and folders.`}
          />
          <ToggleField
            control={form.control}
            name="isDefault"
            label={t`Default kit`}
            description={t`Used when a link has no kit chosen.`}
          />
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">{t`Content layout`}</p>
          <div className="grid grid-cols-1 gap-2">
            {LAYOUTS.map((layout) => (
              <LayoutTile
                key={layout}
                layout={layout}
                active={values.dataroomContentLayout === layout}
                label={layout === "TABLE" ? t`Table` : t`Gallery`}
                locked={layout === "TABLE" && layoutLock.locked}
                onSelect={() => {
                  const select = () =>
                    form.setValue("dataroomContentLayout", layout, {
                      shouldDirty: true,
                    });
                  if (layout === "TABLE" && layoutLock.locked) {
                    layoutLock.guard(select);
                    return;
                  }
                  select();
                }}
              />
            ))}
          </div>
          <p className="pt-2 text-sm font-medium">{t`Appearance`}</p>
          <div className="grid grid-cols-1 gap-2">
            {APPEARANCE_MODES.map((appearance) => (
              <AppearanceTile
                key={appearance}
                appearanceMode={appearance}
                active={values.appearanceMode === appearance}
                label={
                  appearance === "LIGHT"
                    ? t`Light`
                    : appearance === "DARK"
                      ? t`Dark`
                      : t`System`
                }
                description={
                  appearance === "LIGHT"
                    ? t`Always light on viewers`
                    : appearance === "DARK"
                      ? t`Always dark on viewers`
                      : t`Follow viewer device`
                }
                onSelect={() =>
                  form.setValue("appearanceMode", appearance, {
                    shouldDirty: true,
                  })
                }
              />
            ))}
          </div>
          <p className="text-muted-foreground text-xs">
            {t`Light or Dark locks every viewer surface. System follows the viewer's device.`}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <Button
          type="button"
          variant="outline"
          text={t`Cancel`}
          disabled={busy}
          onClick={() =>
            router.push(orgSettingsUrl(organizationSlug, "brand-kits"))
          }
        />
        <Button
          type="submit"
          text={mode === "edit" ? t`Save kit` : t`Create kit`}
          loading={busy}
        />
      </div>
    </div>
  );

  return (
    <>
      <Form {...form}>
        <form onSubmit={onSubmit} className="space-y-3">
          <fieldset
            disabled={isLoading}
            aria-busy={isLoading}
            className="m-0 min-w-0 border-0 p-0"
          >
            <div
              className={cn(
                showPreview && "grid items-start gap-3 xl:grid-cols-2",
              )}
            >
              {formFields}
              {showPreview ? (
                <div ref={previewRef}>
                  <BrandKitPreview
                    values={values}
                    expanded
                    className="xl:sticky xl:top-4 xl:max-h-[calc(100vh-6rem)] xl:overflow-auto"
                  />
                </div>
              ) : null}
            </div>
          </fieldset>
        </form>
      </Form>
      {layoutGate.LimitDialog}
    </>
  );
}
