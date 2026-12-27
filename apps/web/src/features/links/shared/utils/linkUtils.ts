import { msg } from "@lingui/core/macro";

import { accessListConflictSummary } from "@hvelv/shared/lib/accessList";
import {
  PRODUCT_META,
  productFaviconUrl,
  productImageUrl,
} from "@hvelv/shared/lib/brand";
import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";
import {
  WATERMARK_FONT_FAMILIES,
  type WatermarkApplyOn,
  type WatermarkFontFamily,
} from "@hvelv/shared/lib/watermarkFonts";

import { coupleEmailAccess } from "@/features/links/shared/status/emailAccessCoupling";

export {
  WATERMARK_APPLY_ON_VALUES,
  WATERMARK_FONT_FAMILIES,
  type WatermarkApplyOn,
  type WatermarkFontFamily,
} from "@hvelv/shared/lib/watermarkFonts";

/** Longest edge a watermark logo is downscaled to when stored. */
export const WATERMARK_MAX_DIMENSION = 1024;
export const WATERMARK_IMAGE_SCALE_MIN = 0.02;
export const WATERMARK_IMAGE_SCALE_MAX = 1;

/** `url` is the stored image; renderers fetch the bytes when applying the watermark. */
export interface WatermarkImageConfig {
  url: string;
  width: number;
  height: number;
  scale: number;
}

export interface WatermarkConfig {
  text: string;
  isTiled: boolean;
  position: string;
  rotation: number;
  color: string;
  fontSize: number;
  opacity: number;
  fontFamily?: WatermarkFontFamily | undefined;
  applyOn?: WatermarkApplyOn | undefined;
  image?: WatermarkImageConfig | undefined;
}

export interface WatermarkConfigInput {
  enableWatermark?: boolean | undefined;
  watermarkText?: string | undefined;
  watermarkIsTiled?: boolean | undefined;
  watermarkPosition?: string | undefined;
  watermarkRotation?: number | undefined;
  watermarkColor?: string | undefined;
  watermarkFontSize?: number | undefined;
  watermarkOpacity?: number | undefined;
  watermarkFontFamily?: string | undefined;
  watermarkApplyOn?: "both" | "view" | "download" | undefined;
  watermarkImage?: WatermarkImageConfig | undefined;
}

export function buildWatermarkConfig(
  input: WatermarkConfigInput,
): WatermarkConfig | null {
  const {
    enableWatermark,
    watermarkText,
    watermarkIsTiled,
    watermarkPosition,
    watermarkRotation,
    watermarkColor,
    watermarkFontSize,
    watermarkOpacity,
    watermarkFontFamily,
    watermarkApplyOn,
    watermarkImage,
  } = input;
  if (!enableWatermark || (!watermarkText && !watermarkImage)) {
    return null;
  }

  const config: WatermarkConfig = {
    text: watermarkText ?? "",
    isTiled: watermarkIsTiled ?? false,
    position: watermarkPosition || "center",
    rotation: watermarkRotation ?? 45,
    color: watermarkColor || "#000000",
    fontSize: watermarkFontSize ?? 12,
    opacity: watermarkOpacity ?? 0.5,
  };

  // Validate against the known families; unknown fonts are omitted (the
  // renderer falls back) instead of being stored verbatim.
  if (
    watermarkFontFamily &&
    WATERMARK_FONT_FAMILIES.includes(watermarkFontFamily as WatermarkFontFamily)
  ) {
    config.fontFamily = watermarkFontFamily as WatermarkFontFamily;
  }
  if (watermarkApplyOn) config.applyOn = watermarkApplyOn;
  if (watermarkImage) config.image = watermarkImage;

  return config;
}

/** jsonb storage: `null` → `undefined` so the column is omitted. */
export function watermarkConfigForDb(
  config: WatermarkConfig | null,
): WatermarkConfig | undefined {
  return config ?? undefined;
}

export function formatAccessListConflict(
  conflicts: string[],
  translate: MsgTr,
): string {
  if (conflicts.length === 0) {
    return "";
  }

  const { list, hidden } = accessListConflictSummary(conflicts);
  if (hidden > 0) {
    return translate(
      msg`The same email or domain cannot be in both allow and block lists: ${list} and ${hidden} more`,
      { list, hidden },
    );
  }
  return translate(
    msg`The same email or domain cannot be in both allow and block lists: ${list}`,
    { list },
  );
}

export interface CustomFieldInput {
  type: string;
  identifier: string;
  label: string;
  placeholder?: string | undefined;
  required?: boolean | undefined;
  options?: string[] | undefined;
}

function normalizeCustomFieldOptions(options: string[] | undefined): string[] {
  if (!options || options.length === 0) return [];
  const result: string[] = [];
  for (const opt of options) {
    const trimmed = opt.trim();
    if (trimmed.length > 0) result.push(trimmed);
    if (result.length >= 50) break;
  }
  return result;
}

export type ValidCustomFieldType =
  | "SHORT_TEXT"
  | "LONG_TEXT"
  | "NUMBER"
  | "PHONE_NUMBER"
  | "URL"
  | "CHECKBOX"
  | "SELECT"
  | "MULTI_SELECT";

function toCustomFieldType(type: string): ValidCustomFieldType {
  const validTypes: ValidCustomFieldType[] = [
    "SHORT_TEXT",
    "LONG_TEXT",
    "NUMBER",
    "PHONE_NUMBER",
    "URL",
    "CHECKBOX",
    "SELECT",
    "MULTI_SELECT",
  ];

  if (validTypes.includes(type as ValidCustomFieldType)) {
    return type as ValidCustomFieldType;
  }

  return "SHORT_TEXT";
}

export function buildCustomFields(
  customFields: CustomFieldInput[] | undefined,
  linkId: string,
): Array<{
  linkId: string;
  type: ValidCustomFieldType;
  identifier: string;
  label: string;
  placeholder: string | null;
  required: boolean;
  options: string[];
  orderIndex: number;
}> {
  if (!customFields || customFields.length === 0) {
    return [];
  }

  return customFields.map((field, index) => ({
    linkId,
    type: toCustomFieldType(field.type),
    identifier: field.identifier,
    label: field.label,
    placeholder: field.placeholder || null,
    required: field.required ?? false,
    options:
      field.type === "SELECT" || field.type === "MULTI_SELECT"
        ? normalizeCustomFieldOptions(field.options)
        : [],
    orderIndex: index,
  }));
}

export function buildMetaTagFields(
  enableCustomMetaTag: boolean | undefined,
  metaTitle: string | undefined,
  metaDescription: string | undefined,
  metaImage: string | undefined,
  metaFavicon: string | undefined,
  useNull: boolean = false,
): {
  metaTitle: string | null | undefined;
  metaDescription: string | null | undefined;
  metaImage: string | null | undefined;
  metaFavicon: string | null | undefined;
} {
  const nullValue = useNull ? null : undefined;
  return {
    metaTitle: enableCustomMetaTag ? metaTitle : nullValue,
    metaDescription: enableCustomMetaTag ? metaDescription : nullValue,
    metaImage: enableCustomMetaTag ? metaImage : nullValue,
    metaFavicon: enableCustomMetaTag ? metaFavicon : nullValue,
  };
}

function hasAnyCustomMetaTags(options: {
  metaTitle: string | null | undefined;
  metaDescription: string | null | undefined;
  metaImage: string | null | undefined;
  metaFavicon: string | null | undefined;
}): boolean {
  const { metaTitle, metaDescription, metaImage, metaFavicon } = options;
  return !!(
    metaTitle?.trim() ||
    metaDescription?.trim() ||
    metaImage?.trim() ||
    metaFavicon?.trim()
  );
}

export function getEffectiveMetaTags(options: {
  enableCustomMetaTag: boolean | null | undefined;
  metaTitle: string | null | undefined;
  metaDescription: string | null | undefined;
  metaImage: string | null | undefined;
  metaFavicon: string | null | undefined;
}): {
  title: string;
  description: string;
  image: string;
  favicon: string;
} {
  const {
    enableCustomMetaTag,
    metaTitle,
    metaDescription,
    metaImage,
    metaFavicon,
  } = options;

  if (
    enableCustomMetaTag &&
    hasAnyCustomMetaTags({
      metaTitle,
      metaDescription,
      metaImage,
      metaFavicon,
    })
  ) {
    return {
      title: metaTitle?.trim() || PRODUCT_META.title,
      description: metaDescription?.trim() || PRODUCT_META.description,
      image: metaImage?.trim() || productImageUrl(),
      favicon: metaFavicon?.trim() || productFaviconUrl(),
    };
  }

  return {
    title: PRODUCT_META.title,
    description: PRODUCT_META.description,
    image: productImageUrl(),
    favicon: productFaviconUrl(),
  };
}

export function agreementDocId(
  enableAgreement: boolean | undefined,
  agreementDocumentId: string | null | undefined,
  useNull: boolean = false,
): string | null | undefined {
  if (!enableAgreement) {
    return useNull ? null : undefined;
  }

  if (!agreementDocumentId || agreementDocumentId.trim() === "") {
    return useNull ? null : undefined;
  }

  return agreementDocumentId;
}

export function watermarkConfigField(
  enableWatermark: boolean | undefined,
  watermarkConfigId: string | undefined,
  useNull: boolean = false,
): string | null | undefined {
  return enableWatermark ? watermarkConfigId : useNull ? null : undefined;
}

export interface EmailProtectionSettings {
  finalEmailProtected: boolean;
  finalEmailAuthenticated: boolean;
  finalEnableNotification: boolean;
  finalEnableAllowList: boolean;
  finalEnableDenyList: boolean;
}

/** With `emailProtected`, defaults are on; only `undefined` defaults — explicit `false` wins. */
export function processEmailProtection(
  emailProtected: boolean | undefined,
  emailAuthenticated: boolean | undefined,
  enableNotification: boolean | undefined,
  allowList: string | undefined,
  enableAllowList: boolean | undefined,
  denyList: string | undefined,
  enableDenyList: boolean | undefined,
): EmailProtectionSettings {
  // One coupling rule with update, plus secure create defaults when omitted.
  const coupled = coupleEmailAccess(
    {
      emailProtected: true,
      emailAuthenticated: true,
      enableNotification: true,
    },
    { emailProtected, emailAuthenticated, enableNotification },
  );
  const finalEmailProtected = coupled.emailProtected;
  const isEmailProtectedTrue = finalEmailProtected;
  const finalEmailAuthenticated = coupled.emailAuthenticated;
  const finalEnableNotification = coupled.enableNotification;

  const finalEnableAllowList = isEmailProtectedTrue
    ? !!(allowList?.trim() || enableAllowList)
    : (enableAllowList ?? false);

  const finalEnableDenyList = isEmailProtectedTrue
    ? !!(denyList?.trim() || enableDenyList)
    : (enableDenyList ?? false);

  return {
    finalEmailProtected,
    finalEmailAuthenticated,
    finalEnableNotification,
    finalEnableAllowList,
    finalEnableDenyList,
  };
}
