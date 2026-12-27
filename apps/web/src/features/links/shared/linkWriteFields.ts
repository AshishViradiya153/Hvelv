import {
  WATERMARK_FONT_FAMILIES,
  type CustomFieldInput,
} from "./utils/linkUtils";

export interface LinkWatermarkImageInput {
  dataUrl?: string | undefined;
  url?: string | undefined;
  width: number;
  height: number;
  scale: number;
}

export interface LinkProtectionFields {
  emailProtected?: boolean | undefined;
  emailAuthenticated?: boolean | undefined;
  allowDownload?: boolean | undefined;
  enableNotification?: boolean | undefined;
  enablePassword?: boolean | undefined;
  password?: string | undefined;
  enableScreenshotProtection?: boolean | undefined;
  enableScreenFencing?: boolean | undefined;
  enableSearch?: boolean | undefined;
  expiresAt?: string | null | undefined;
  enableAllowList?: boolean | undefined;
  allowList?: string | undefined;
  enableDenyList?: boolean | undefined;
  denyList?: string | undefined;
  enableCustomMetaTag?: boolean | undefined;
  enableAgreement?: boolean | undefined;
  agreementId?: string | undefined;
}

export interface LinkWatermarkFields {
  enableWatermark?: boolean | undefined;
  watermarkConfigId?: string | undefined;
  watermarkText?: string | undefined;
  watermarkImage?: LinkWatermarkImageInput | undefined;
  watermarkIsTiled?: boolean | undefined;
  watermarkPosition?: string | undefined;
  watermarkRotation?: number | undefined;
  watermarkColor?: string | undefined;
  watermarkFontSize?: number | undefined;
  watermarkOpacity?: number | undefined;
  watermarkFontFamily?: (typeof WATERMARK_FONT_FAMILIES)[number] | undefined;
  watermarkApplyOn?: "both" | "view" | "download" | undefined;
}

export interface LinkMetaFields {
  metaTitle?: string | undefined;
  metaDescription?: string | undefined;
  metaImage?: string | undefined;
  metaFavicon?: string | undefined;
}

export interface LinkCustomFields {
  enableCustomFields?: boolean | undefined;
  customFields?: CustomFieldInput[] | undefined;
}

export interface LinkMediaFields {
  pauseWhenMuted?: boolean | undefined;
  disablePlaybackSpeedChange?: boolean | undefined;
  disableFastForward?: boolean | undefined;
}

/** The scalar fields every link write shares (pre-normalization shapes). */
export type LinkWriteFields = LinkProtectionFields &
  LinkWatermarkFields &
  LinkMetaFields &
  LinkCustomFields &
  LinkMediaFields & {
    tagIds?: string[] | undefined;
    brandKitId?: string | null | undefined;
    enableIndexFile?: boolean | undefined;
  };
