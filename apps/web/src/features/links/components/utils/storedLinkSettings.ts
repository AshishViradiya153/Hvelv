import type { LinkValues } from "@/features/links/components/types/CreateLinkSheet.defaults";
import {
  resolveEnableSearch,
  type LinkCreateContext,
} from "@/features/links/shared/core/linkCreateContext.ts";
import { watermarkConfigFieldsSchema } from "@/lib/utils/watermark/watermarkConfigSchemas";

/** The settings a saved link or a link preset carries. */
export type StoredLinkSettings = {
  emailProtected?: boolean | null | undefined;
  emailAuthenticated?: boolean | null | undefined;
  allowDownload?: boolean | null | undefined;
  enableNotification?: boolean | null | undefined;
  enablePassword?: boolean | null | undefined;
  enableScreenshotProtection?: boolean | null | undefined;
  enableScreenFencing?: boolean | null | undefined;
  enableSearch?: boolean | null | undefined;
  expiresAt?: Date | string | null | undefined;
  enableAllowList?: boolean | null | undefined;
  allowList?: string[] | null | undefined;
  enableDenyList?: boolean | null | undefined;
  denyList?: string[] | null | undefined;
  enableCustomMetaTag?: boolean | null | undefined;
  enableEmbed?: boolean | null | undefined;
  metaTitle?: string | null | undefined;
  metaDescription?: string | null | undefined;
  metaImage?: string | null | undefined;
  metaFavicon?: string | null | undefined;
  enableAgreement?: boolean | null | undefined;
  agreementId?: string | null | undefined;
  enableWatermark?: boolean | null | undefined;
  watermarkConfigId?: string | null | undefined;
  watermarkConfig?: unknown;
  enableCustomFields?: boolean | null | undefined;
  customFields?: unknown;
  pauseWhenMuted?: boolean | null | undefined;
  disablePlaybackSpeedChange?: boolean | null | undefined;
  disableFastForward?: boolean | null | undefined;
  enableIndexFile?: boolean | null | undefined;
};

const storedWatermark = watermarkConfigFieldsSchema.partial();

function watermarkValues(settings: StoredLinkSettings, hidden: boolean) {
  const parsed = storedWatermark.safeParse(settings.watermarkConfig ?? {});
  const wm = !hidden && parsed.success ? parsed.data : {};
  return {
    enableWatermark: !hidden && (settings.enableWatermark ?? false),
    watermarkConfigId: hidden ? "" : (settings.watermarkConfigId ?? ""),
    watermarkText: wm.text ?? "",
    watermarkImage: wm.image,
    watermarkIsTiled: wm.isTiled ?? false,
    watermarkPosition: wm.position ?? "center",
    watermarkRotation: wm.rotation ?? 45,
    watermarkColor: wm.color ?? "#000000",
    watermarkFontSize: wm.fontSize ?? 12,
    watermarkOpacity: wm.opacity ?? 0.5,
    watermarkFontFamily: wm.fontFamily ?? "helvetica",
    watermarkApplyOn: wm.applyOn ?? "both",
  } satisfies Partial<LinkValues>;
}

/** Form values for a saved link or preset, clamped to what this link can use.
 *  The password is never loaded: only its hash is stored. */
export function storedLinkSettingsValues(
  settings: StoredLinkSettings,
  context: LinkCreateContext,
) {
  const customFieldsAllowed = !context.isMedia && context.isPageConvertible;
  return {
    emailProtected: settings.emailProtected ?? true,
    emailAuthenticated: settings.emailAuthenticated ?? false,
    allowDownload: context.documentDownloadOnly
      ? true
      : (settings.allowDownload ?? false),
    enableNotification: settings.enableNotification ?? false,
    enablePassword: settings.enablePassword ?? false,
    password: "",
    enableScreenshotProtection:
      !context.isFileRequest && (settings.enableScreenshotProtection ?? false),
    enableScreenFencing:
      !context.isFileRequest && (settings.enableScreenFencing ?? false),
    enableSearch: resolveEnableSearch(settings.enableSearch, context),
    expiresAt: settings.expiresAt
      ? new Date(settings.expiresAt).toISOString()
      : undefined,
    enableAllowList: settings.enableAllowList ?? false,
    allowList: settings.allowList?.join(", ") ?? "",
    enableDenyList: settings.enableDenyList ?? false,
    denyList: settings.denyList?.join(", ") ?? "",
    enableCustomMetaTag: settings.enableCustomMetaTag ?? false,
    enableEmbed: settings.enableEmbed ?? false,
    metaTitle: settings.metaTitle ?? "",
    metaDescription: settings.metaDescription ?? "",
    metaImage: settings.metaImage ?? "",
    metaFavicon: settings.metaFavicon ?? "",
    enableAgreement: settings.enableAgreement ?? false,
    agreementId: settings.agreementId || undefined,
    ...watermarkValues(settings, context.isWatermarkFencingExempt),
    enableCustomFields:
      customFieldsAllowed && (settings.enableCustomFields ?? false),
    customFields:
      customFieldsAllowed && Array.isArray(settings.customFields)
        ? settings.customFields.filter(
            (field): field is NonNullable<LinkValues["customFields"]>[number] =>
              typeof field === "object" && field !== null,
          )
        : [],
    pauseWhenMuted: settings.pauseWhenMuted ?? false,
    disablePlaybackSpeedChange: settings.disablePlaybackSpeedChange ?? false,
    disableFastForward: settings.disableFastForward ?? false,
    enableIndexFile: settings.enableIndexFile ?? false,
  } satisfies Partial<LinkValues>;
}
