import "server-only";

import { db } from "@hvelv/db";
import { type LinkPresetDetailRow } from "@hvelv/shared/api/schemas/link-presets";

interface LinkPresetOptions {
  linkPresetId: string;
  organizationId: string;
}

/** DB row shape: the documented wire fields with Date columns. */
export type LinkPresetDetails = LinkPresetDetailRow;

export async function getLinkPreset(
  params: LinkPresetOptions,
): Promise<LinkPresetDetails | null> {
  const linkPreset = await db.query.LinkPreset.findFirst({
    columns: {
      id: true,
      name: true,
      emailProtected: true,
      emailAuthenticated: true,
      allowDownload: true,
      enableNotification: true,
      enablePassword: true,
      enableScreenshotProtection: true,
      enableScreenFencing: true,
      enableSearch: true,
      expiresAt: true,
      enableAllowList: true,
      allowList: true,
      enableDenyList: true,
      denyList: true,
      enableCustomMetaTag: true,
      metaTitle: true,
      metaDescription: true,
      metaImage: true,
      metaFavicon: true,
      enableAgreement: true,
      agreementDocumentId: true,
      enableIndexFile: true,
      viewerUploadEnabled: true,
      enableWatermark: true,
      watermarkConfigId: true,
      watermarkConfigJson: true,
      enableCustomFields: true,
      customFields: true,
      pauseWhenMuted: true,
      disablePlaybackSpeedChange: true,
      disableFastForward: true,
      brandKitId: true,
      isDefault: true,
      createdAt: true,
      updatedAt: true,
    },
    where: { id: params.linkPresetId, organizationId: params.organizationId },
    with: {
      watermarkConfig: {
        columns: { watermarkConfig: true },
      },
    },
  });

  if (!linkPreset) {
    return null;
  }

  let watermarkConfigValue: LinkPresetDetails["watermarkConfig"] = null;

  if (linkPreset.watermarkConfigId && linkPreset.watermarkConfig) {
    watermarkConfigValue = linkPreset.watermarkConfig
      .watermarkConfig as LinkPresetDetails["watermarkConfig"];
  } else if (linkPreset.watermarkConfigJson) {
    watermarkConfigValue = linkPreset.watermarkConfigJson;
  }

  const customFields = linkPreset.customFields
    ? (linkPreset.customFields as LinkPresetDetails["customFields"])
    : null;

  const presetTags = await db.query.LinkPresetTag.findMany({
    columns: { tagId: true },
    where: { linkPresetId: linkPreset.id },
  });

  return {
    id: linkPreset.id,
    name: linkPreset.name,
    emailProtected: linkPreset.emailProtected,
    emailAuthenticated: linkPreset.emailAuthenticated,
    allowDownload: linkPreset.allowDownload,
    enableNotification: linkPreset.enableNotification,
    enablePassword: linkPreset.enablePassword,
    enableScreenshotProtection: linkPreset.enableScreenshotProtection,
    enableScreenFencing: linkPreset.enableScreenFencing,
    enableSearch: linkPreset.enableSearch,
    expiresAt: linkPreset.expiresAt,
    enableAllowList: linkPreset.enableAllowList,
    allowList: linkPreset.allowList ?? [],
    enableDenyList: linkPreset.enableDenyList,
    denyList: linkPreset.denyList ?? [],
    enableCustomMetaTag: linkPreset.enableCustomMetaTag,
    metaTitle: linkPreset.metaTitle,
    metaDescription: linkPreset.metaDescription,
    metaImage: linkPreset.metaImage,
    metaFavicon: linkPreset.metaFavicon,
    enableAgreement: linkPreset.enableAgreement,
    agreementId: linkPreset.agreementDocumentId,
    enableIndexFile: linkPreset.enableIndexFile,
    viewerUploadEnabled: linkPreset.viewerUploadEnabled,
    enableWatermark: linkPreset.enableWatermark,
    watermarkConfigId: linkPreset.watermarkConfigId,
    watermarkConfig: watermarkConfigValue,
    enableCustomFields:
      (customFields?.length ?? 0) > 0 || Boolean(linkPreset.enableCustomFields),
    customFields,
    pauseWhenMuted: linkPreset.pauseWhenMuted,
    disablePlaybackSpeedChange: linkPreset.disablePlaybackSpeedChange,
    disableFastForward: linkPreset.disableFastForward,
    brandKitId: linkPreset.brandKitId ?? null,
    tagIds: presetTags.map((t) => t.tagId),
    isDefault: linkPreset.isDefault,
    createdAt: linkPreset.createdAt,
    updatedAt: linkPreset.updatedAt,
  };
}
