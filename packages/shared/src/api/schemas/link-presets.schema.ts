import { z } from "zod";

import { WATERMARK_APPLY_ON_VALUES } from "../../lib/watermarkFonts.js";

// Link-preset API contract: wire schemas describe the v1 JSON, row schemas
// keep the same fields with dates coerced for the query layer and fetchers.

export const linkPresetListItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  isDefault: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const linkPresetSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
});

export const linkPresetWatermarkConfigSchema = z
  .object({
    text: z.string().optional(),
    image: z
      .object({
        url: z.string(),
        width: z.number().int(),
        height: z.number().int(),
        scale: z.number(),
      })
      .optional(),
    isTiled: z.boolean().optional(),
    color: z.string().optional(),
    fontSize: z.number().optional(),
    opacity: z.number().optional(),
    rotation: z.number().optional(),
    position: z.string().optional(),
    fontFamily: z.string().optional(),
    applyOn: z.enum(WATERMARK_APPLY_ON_VALUES).optional(),
  })
  .nullable();

export const linkPresetCustomFieldSchema = z.object({
  type: z.string(),
  identifier: z.string(),
  label: z.string(),
  placeholder: z.string().optional(),
  required: z.boolean().optional(),
  options: z.array(z.string()).optional(),
});

export const linkPresetDetailSchema = z.object({
  id: z.string(),
  name: z.string(),
  emailProtected: z.boolean().nullable(),
  emailAuthenticated: z.boolean().nullable(),
  allowDownload: z.boolean().nullable(),
  enableNotification: z.boolean().nullable(),
  enablePassword: z.boolean().nullable(),
  enableScreenshotProtection: z.boolean().nullable(),
  enableScreenFencing: z.boolean().nullable(),
  enableSearch: z.boolean().nullable(),
  expiresAt: z.string().nullable(),
  enableAllowList: z.boolean().nullable(),
  allowList: z.array(z.string()),
  enableDenyList: z.boolean().nullable(),
  denyList: z.array(z.string()),
  enableCustomMetaTag: z.boolean().nullable(),
  metaTitle: z.string().nullable(),
  metaDescription: z.string().nullable(),
  metaImage: z.string().nullable(),
  metaFavicon: z.string().nullable(),
  enableAgreement: z.boolean().nullable(),
  agreementId: z.string().nullable(),
  enableIndexFile: z.boolean().nullable(),
  viewerUploadEnabled: z.boolean().nullable(),
  enableWatermark: z.boolean().nullable(),
  watermarkConfigId: z.string().nullable(),
  watermarkConfig: linkPresetWatermarkConfigSchema,
  enableCustomFields: z.boolean().nullable(),
  customFields: z.array(linkPresetCustomFieldSchema).nullable(),
  pauseWhenMuted: z.boolean().nullable(),
  disablePlaybackSpeedChange: z.boolean().nullable(),
  disableFastForward: z.boolean().nullable(),
  brandKitId: z.string().nullable(),
  tagIds: z.array(z.string()),
  isDefault: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const linkPresetListPayloadSchema = z.object({
  linkPresets: z.array(linkPresetListItemSchema),
  total: z.number().int(),
  etag: z.string(),
});

export const linkPresetDeletedSchema = z.object({
  deleted: z.literal(true),
});

/** DB rows: identical fields, Date columns instead of their ISO strings. */
export const linkPresetListRowSchema = linkPresetListItemSchema.extend({
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});

export const linkPresetDetailRowSchema = linkPresetDetailSchema.extend({
  expiresAt: z.coerce.date().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});

export const linkPresetListRowPayloadSchema =
  linkPresetListPayloadSchema.extend({
    linkPresets: z.array(linkPresetListRowSchema),
  });

export type LinkPresetListItem = z.infer<typeof linkPresetListItemSchema>;
export type LinkPresetListRow = z.infer<typeof linkPresetListRowSchema>;
export type LinkPresetListRowPayload = z.infer<
  typeof linkPresetListRowPayloadSchema
>;
export type LinkPresetSummary = z.infer<typeof linkPresetSummarySchema>;
export type LinkPresetDetail = z.infer<typeof linkPresetDetailSchema>;
export type LinkPresetDetailRow = z.infer<typeof linkPresetDetailRowSchema>;
