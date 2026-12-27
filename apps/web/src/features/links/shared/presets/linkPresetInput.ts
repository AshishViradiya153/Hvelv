import type { z } from "zod";

import type {
  createLinkPresetSchema,
  updateLinkPresetSchema,
} from "@hvelv/shared/api/schemas/v1-writes";

type CreateInput = z.infer<typeof createLinkPresetSchema>;
type UpdateInput = z.infer<typeof updateLinkPresetSchema>;

function mapFields(data: CreateInput | UpdateInput) {
  return {
    emailProtected: data.email_protected,
    emailAuthenticated: data.email_authenticated,
    allowDownload: data.allow_download,
    enableNotification: data.enable_notification,
    enablePassword: data.enable_password,
    password: data.password,
    enableScreenshotProtection: data.enable_screenshot_protection,
    enableScreenFencing: data.enable_screen_fencing,
    enableIndexFile: data.enable_index_file,
    enableSearch: data.enable_search,
    expiresAt: data.expires_at,
    enableAllowList: data.enable_allow_list,
    allowList: data.allow_list,
    enableDenyList: data.enable_deny_list,
    denyList: data.deny_list,
    enableCustomMetaTag: data.enable_custom_meta_tag,
    metaTitle: data.meta_title,
    metaDescription: data.meta_description,
    metaImage: data.meta_image,
    metaFavicon: data.meta_favicon,
    enableAgreement: data.enable_agreement,
    agreementId: data.agreement_id,
    viewerUploadEnabled: data.viewer_upload_enabled,
    enableWatermark: data.enable_watermark,
    watermarkConfigId: data.watermark_config_id,
    watermarkText: data.watermark_text,
    watermarkIsTiled: data.watermark_is_tiled,
    watermarkPosition: data.watermark_position,
    watermarkRotation: data.watermark_rotation,
    watermarkColor: data.watermark_color,
    watermarkFontSize: data.watermark_font_size,
    watermarkOpacity: data.watermark_opacity,
    watermarkFontFamily: data.watermark_font_family,
    watermarkApplyOn: data.watermark_apply_on,
    enableCustomFields: data.enable_custom_fields,
    customFields: data.custom_fields,
    pauseWhenMuted: data.pause_when_muted,
    disablePlaybackSpeedChange: data.disable_playback_speed_change,
    disableFastForward: data.disable_fast_forward,
    brandKitId: data.brand_kit_id,
    tagIds: data.tag_ids,
  };
}

/** The public API's snake_case body → the camelCase shape the write core takes. */
export function mapLinkPresetInput(
  data: CreateInput,
): { name: string } & ReturnType<typeof mapFields>;
export function mapLinkPresetInput(data: UpdateInput): {
  name?: string | undefined;
} & ReturnType<typeof mapFields>;
export function mapLinkPresetInput(data: CreateInput | UpdateInput) {
  return { name: data.name, ...mapFields(data) };
}
