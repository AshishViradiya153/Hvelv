"use client";

import Link from "next/link";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Card, CardContent } from "@hvelv/ui/components/card";
import { Form } from "@hvelv/ui/components/form";
import { Save, X } from "@hvelv/ui/components/icons";
import { Label } from "@hvelv/ui/components/label";
import { Switch } from "@hvelv/ui/components/switch";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";
import { TextareaField } from "@/components/common/forms/TextareaField";
import type { LinkPage } from "@/features/content/server";
import { BrandKitSelect } from "@/features/links/components/fields/BrandKitSelect";
import { LinkSectionField } from "@/features/links/components/fields/LinkSectionField";
import { AccessControlGroup } from "@/features/links/components/presets/access/AccessControlGroup";
import { AccessListsGroup } from "@/features/links/components/presets/access/AccessListsGroup";
import { ScreenFencingGroup } from "@/features/links/components/presets/access/ScreenFencingGroup";
import { SecurityGroup } from "@/features/links/components/presets/access/SecurityGroup";
import { AgreementGroup } from "@/features/links/components/presets/content/AgreementGroup";
import { ExpirationGroup } from "@/features/links/components/presets/content/ExpirationGroup";
import { IndexFileGroup } from "@/features/links/components/presets/content/IndexFileGroup";
import { MediaPlayerSettingsGroup } from "@/features/links/components/presets/content/MediaPlayerSettingsGroup";
import {
  EmbedSettingsGroup,
  MetaTagsGroup,
} from "@/features/links/components/presets/content/MetaTagsGroup";
import { ViewingOptionsGroup } from "@/features/links/components/presets/content/ViewingOptionsGroup";
import { WatermarkGroup } from "@/features/links/components/presets/watermarks/WatermarkGroup";
import type { LinkValues } from "@/features/links/components/types/CreateLinkSheet.defaults";
import { useLinkSettings } from "@/features/links/hooks/useLinkSettings";
import { orgSettingsUrl } from "@/lib/utils/routes/settingsRoutes";

interface LinkSettingsFormProps {
  link: LinkPage;
  organizationSlug: string;
  refresh: () => Promise<void>;
}

export function LinkSettingsForm({
  link,
  organizationSlug,
  refresh,
}: LinkSettingsFormProps) {
  const { t } = useLingui();
  const {
    form,
    isLoading,
    isSaving,
    isApplyingPreset,
    isDirty,
    linkPresets,
    brandKits,
    agreements,
    watermarkConfigs,
    showAgreementIssue,
    locks,
    linkContext,
    hideWatermarkFields,
    fileRequestMode,
    isDataroomLink,
    dataRoomId,
    documentType,
    organizationId,
    viewerUploadEnabled,
    setViewerUploadEnabled,
    sectionOptions,
    totalSections,
    sectionsLoaded,
    sectionsError,
    boardSectionIds,
    setBoardSectionIds,
    createSection,
    isEmailProtectedLocked,
    isEmailAuthLocked,
    handleSave,
    handleDiscard,
    handleApplyPreset,
  } = useLinkSettings({ link, organizationSlug, refresh });

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSave)} className="space-y-6">
        <Card>
          <CardContent className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">{t`Apply preset`}</p>
              <Link
                href={orgSettingsUrl(organizationSlug, "linkpreset")}
                className="text-primary hover:text-primary/80 text-xs underline"
              >
                {t`Manage`}
              </Link>
            </div>
            {!isLoading && linkPresets.length === 0 ? null : (
              <DropdownSelect
                value={null}
                placeholder={t`Select a preset to fill settings`}
                disabled={isSaving || isApplyingPreset || isLoading}
                options={linkPresets.map((preset) => {
                  const presetName = preset.name;
                  return {
                    value: preset.id,
                    label: preset.isDefault
                      ? t`${presetName} (Default)`
                      : presetName,
                    keywords: [presetName, preset.id],
                  };
                })}
                onValueChange={(value) => {
                  void handleApplyPreset(value ?? undefined);
                }}
              />
            )}
            {!isLoading && isApplyingPreset && (
              <p className="text-muted-foreground text-xs">
                {t`Loading preset`}
              </p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">{t`Brand Kit`}</p>
              <Link
                href={orgSettingsUrl(organizationSlug, "brand-kits")}
                className="text-primary hover:text-primary/80 text-xs underline"
              >
                {t`Manage`}
              </Link>
            </div>
            <BrandKitSelect
              value={form.watch("brandKitId")}
              onChange={(v) =>
                form.setValue("brandKitId", v, { shouldDirty: true })
              }
              brandKits={brandKits}
              disabled={isSaving || isLoading}
            />
            <p className="text-muted-foreground text-xs">
              {t`Branding on the auth and share pages for this link.`}
            </p>
          </CardContent>
        </Card>
        <div className="grid gap-6 lg:grid-cols-2">
          {fileRequestMode && (
            <Card className="lg:col-span-2">
              <CardContent className="flex flex-col gap-4">
                <TextareaField<LinkValues>
                  control={form.control}
                  name="description"
                  label={t`Description`}
                  placeholder={t`e.g., Upload your Q1 invoices and receipts here`}
                  description={t`Shown to recipients on the upload page`}
                  rows={3}
                  disabled={isSaving || isLoading}
                />
              </CardContent>
            </Card>
          )}
          {isDataroomLink && dataRoomId ? (
            <Card className="lg:col-span-2">
              <CardContent className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <Label
                      htmlFor="dr-viewer-upload-settings"
                      className="text-sm"
                    >
                      <Trans>Allow document upload</Trans>
                    </Label>
                    <p className="text-muted-foreground text-xs">
                      <Trans>
                        When on, viewers get an Uploads tab for open-bucket
                        drops into this data room.
                      </Trans>
                    </p>
                  </div>
                  <Switch
                    id="dr-viewer-upload-settings"
                    checked={viewerUploadEnabled}
                    disabled={isSaving || isLoading}
                    aria-busy={isLoading || undefined}
                    onCheckedChange={(next) => {
                      setViewerUploadEnabled(next);
                      if (next) {
                        form.setValue("emailProtected", true, {
                          shouldValidate: false,
                        });
                        form.setValue("emailAuthenticated", true, {
                          shouldValidate: false,
                        });
                      }
                    }}
                  />
                </div>
                {viewerUploadEnabled ? (
                  <TextareaField<LinkValues>
                    control={form.control}
                    name="description"
                    label={t`Description`}
                    placeholder={t`e.g., Upload your Q1 invoices and receipts here.`}
                    description={t`Shown to recipients on the upload page`}
                    rows={3}
                    disabled={isSaving}
                  />
                ) : null}
              </CardContent>
            </Card>
          ) : null}
          {isDataroomLink && dataRoomId ? (
            <Card className="lg:col-span-2">
              <CardContent className="flex flex-col gap-4">
                <LinkSectionField
                  options={sectionOptions}
                  totalSections={totalSections}
                  value={boardSectionIds}
                  onChange={setBoardSectionIds}
                  onCreateSection={createSection}
                  disabled={isSaving || isLoading}
                  loading={isLoading || (!sectionsLoaded && !sectionsError)}
                  loadError={sectionsError}
                />
              </CardContent>
            </Card>
          ) : null}
          <AccessControlGroup
            collapsible={false}
            disabled={isLoading}
            disableEmailProtected={isEmailProtectedLocked}
            disableEmailAuthenticated={isEmailAuthLocked}
            hideAllowDownload={linkContext.hideAllowDownload}
            allowDownloadInfoMode={
              fileRequestMode
                ? "document"
                : dataRoomId
                  ? "dataroom"
                  : "document"
            }
            notificationInfoMode={
              fileRequestMode || dataRoomId ? "upload" : "document"
            }
            lock={locks.notify}
            emailAuthenticatedLock={locks.emailAuthenticated}
          />

          <AccessListsGroup
            collapsible={false}
            disabled={isLoading}
            hideBlockList={false}
            lock={locks.secure}
          />

          <SecurityGroup
            collapsible={false}
            disabled={isLoading}
            hideScreenshotProtection={fileRequestMode}
            isEditing
            lock={locks.secure}
          />
          {!fileRequestMode && !linkContext.isWatermarkFencingExempt && (
            <ScreenFencingGroup
              collapsible={false}
              disabled={isLoading}
              hideForFileRequest={fileRequestMode}
              lock={locks.screenFencing}
            />
          )}
          {linkContext.canEnableSearch ? (
            <ViewingOptionsGroup
              collapsible={false}
              disabled={isLoading}
              lock={locks.search}
            />
          ) : null}

          <ExpirationGroup
            collapsible={false}
            disabled={isLoading}
            lock={locks.notify}
          />

          {showAgreementIssue ? (
            <div className="border-warning/40 bg-warning/10 rounded-md border px-3 py-2 text-sm lg:col-span-2">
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
            collapsible={false}
            disabled={isLoading}
            agreements={agreements}
            organizationSlug={organizationSlug}
            lock={locks.nda}
          />

          <MetaTagsGroup
            collapsible={false}
            disabled={isLoading}
            showPreview={false}
            organizationId={organizationId}
            organizationSlug={organizationSlug}
            mode="edit"
            lock={locks.notify}
          />

          <EmbedSettingsGroup collapsible={false} disabled={isLoading} />

          {!hideWatermarkFields && !fileRequestMode && (
            <WatermarkGroup
              collapsible={false}
              watermarkConfigs={watermarkConfigs}
              organizationSlug={organizationSlug}
              disableCustomFields={!linkContext.isPageConvertible}
              documentType={documentType}
              lock={locks.secure}
            />
          )}

          {linkContext.isMedia && !fileRequestMode && (
            <MediaPlayerSettingsGroup collapsible={false} />
          )}

          {isDataroomLink && dataRoomId && (
            <IndexFileGroup
              collapsible={false}
              disabled={isLoading}
              lock={locks.index}
            />
          )}
        </div>

        {isDirty || isLoading ? (
          <div className="border-border bg-background/95 sticky bottom-0 z-10 -mx-6 border-t px-6 py-3 backdrop-blur">
            <div className="flex items-center justify-between gap-3">
              <p className="text-muted-foreground text-sm">
                <Trans>You have unsaved changes</Trans>
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleDiscard}
                  disabled={isSaving || isLoading}
                  icon={<X className="h-4 w-4" />}
                  text={t`Discard`}
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={isSaving || isLoading}
                  icon={<Save className="h-4 w-4" />}
                  text={isSaving ? t`Saving...` : t`Save changes`}
                />
              </div>
            </div>
          </div>
        ) : null}
      </form>
    </Form>
  );
}
