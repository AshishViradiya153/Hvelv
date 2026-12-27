"use client";

import type { FeatureLock } from "@/features/billing";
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
import { getLinkCreateContext } from "@/features/links/shared/core/linkCreateContext.ts";

interface CreateLinkGroupsProps {
  isMinimalView: boolean;
  fileRequestMode: boolean;
  dataRoomId?: string | undefined;
  isEditing: boolean;
  metaMode: "create" | "edit";
  organizationSlug: string;
  organizationId: string;
  agreements: Parameters<typeof AgreementGroup>[0]["agreements"];
  watermarkConfigs: Parameters<typeof WatermarkGroup>[0]["watermarkConfigs"];
  documentType?:
    Parameters<typeof WatermarkGroup>[0]["documentType"] | undefined;
  uploadingMetaImage: boolean;
  uploadingMetaFavicon: boolean;
  onUploadStateChange: (
    field: "metaImage" | "metaFavicon",
    uploading: boolean,
  ) => void;
  linkContext: ReturnType<typeof getLinkCreateContext>;
  emailProtectedLocked: boolean;
  emailAuthLocked: boolean;
  isBusy: boolean;
  scope: "access" | "settings";
  locks: {
    notify: FeatureLock;
    emailAuthenticated: FeatureLock;
    secure: FeatureLock;
    screenFencing: FeatureLock;
    search: FeatureLock;
    nda: FeatureLock;
    index: FeatureLock;
  };
}

export function CreateLinkGroups({
  isMinimalView,
  fileRequestMode,
  dataRoomId,
  isEditing,
  metaMode,
  organizationSlug,
  organizationId,
  agreements,
  watermarkConfigs,
  documentType,
  uploadingMetaImage,
  uploadingMetaFavicon,
  onUploadStateChange,
  linkContext,
  emailProtectedLocked,
  emailAuthLocked,
  isBusy,
  locks,
  scope,
}: CreateLinkGroupsProps) {
  return (
    <>
      {scope === "access" ? (
        <AccessControlGroup
          hideTitle={isMinimalView}
          disableEmailProtected={emailProtectedLocked}
          disableEmailAuthenticated={emailAuthLocked}
          hideAllowDownload={linkContext.hideAllowDownload}
          allowDownloadInfoMode={
            fileRequestMode ? "document" : dataRoomId ? "dataroom" : "document"
          }
          notificationInfoMode={
            fileRequestMode || dataRoomId ? "upload" : "document"
          }
          lock={locks.notify}
          emailAuthenticatedLock={locks.emailAuthenticated}
        />
      ) : null}

      {scope === "access" && !fileRequestMode && dataRoomId && (
        <IndexFileGroup
          lock={locks.index}
          disabled={isBusy}
          hideTitle={isMinimalView}
        />
      )}

      {scope === "settings" ? (
        <>
          <AccessListsGroup hideTitle={isMinimalView} lock={locks.secure} />
          <SecurityGroup
            hideTitle={isMinimalView}
            hideScreenshotProtection={fileRequestMode}
            isEditing={isEditing}
            lock={locks.secure}
          />
          {!fileRequestMode && !linkContext.isWatermarkFencingExempt && (
            <ScreenFencingGroup
              hideTitle={isMinimalView}
              lock={locks.screenFencing}
            />
          )}
          {linkContext.canEnableSearch ? (
            <ViewingOptionsGroup
              hideTitle={isMinimalView}
              lock={locks.search}
            />
          ) : null}
          <ExpirationGroup hideTitle={isMinimalView} lock={locks.notify} />
          <AgreementGroup
            agreements={agreements}
            organizationSlug={organizationSlug}
            hideTitle={isMinimalView}
            lock={locks.nda}
          />
          <MetaTagsGroup
            showPreview={false}
            hideTitle={isMinimalView}
            uploadingMetaImage={uploadingMetaImage}
            uploadingMetaFavicon={uploadingMetaFavicon}
            organizationId={organizationId}
            organizationSlug={organizationSlug}
            mode={metaMode}
            lock={locks.notify}
            onUploadStateChange={onUploadStateChange}
          />
          <EmbedSettingsGroup hideTitle={isMinimalView} />
          {!fileRequestMode &&
            !linkContext.isNotion &&
            !linkContext.isMedia && (
              <WatermarkGroup
                watermarkConfigs={watermarkConfigs}
                organizationSlug={organizationSlug}
                hideTitle={isMinimalView}
                disableCustomFields={!linkContext.isPageConvertible}
                documentType={documentType}
                lock={locks.secure}
              />
            )}
          {!fileRequestMode && linkContext.isMedia && (
            <MediaPlayerSettingsGroup hideTitle={isMinimalView} />
          )}
        </>
      ) : null}
    </>
  );
}
