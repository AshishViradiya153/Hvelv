import "server-only";

import { z } from "zod";

import {
  ACCESS_LIST_MAX_LENGTH,
  MAX_TAGS_PER_ENTITY,
  nameField,
  WATERMARK_TEXT_MAX_LENGTH,
} from "@hvelv/shared/api/schemas/v1-writes";
import { sourceMessageText, type MsgTr } from "@hvelv/shared/lib/i18n/msgTr";
import {
  dataroomIdSchema,
  documentIdSchema,
  organizationIdSchema,
} from "@hvelv/shared/lib/ids";
import {
  CUSTOM_FIELD_TYPES,
  MAX_LINK_CUSTOM_FIELDS,
} from "@hvelv/shared/lib/linkCustomFields";

import { LINK_DESCRIPTION_MAX_LENGTH } from "@/features/links/shared/status/linkDescription.ts";
import {
  linkRuleIssues,
  linkRuleMessage,
  type LinkRuleMessages,
  type LinkRuleValues,
} from "@/features/links/shared/utils/linkRuleIssues.ts";
import { formatAccessListConflict } from "@/features/links/shared/utils/linkUtils.ts";
import { isServeableStoredImageUrl } from "@/lib/storage/imageUrl";
import { watermarkImageSchema } from "@/lib/utils/watermark/watermarkConfigSchemas";

/** Module-level schemas have no request locale; render the source message. */
const sourceTranslator: MsgTr = sourceMessageText;

const LINK_RULE_MESSAGES: LinkRuleMessages = {
  custom_fields_required:
    "At least one custom field is required when custom fields are enabled",
  duplicateIdentifier: "Identifiers must be unique",
  custom_field_options_required:
    "At least one option is required for select fields",
  optionsNotAllowed: "Options are only supported for select fields",
  password_required: "Password is required when password protection is enabled",
  agreement_required: "Please select an agreement",
  agreement_requires_email:
    "Agreement requires email protection so viewers can be identified",
  watermark_required:
    "Please select a watermark config, enter watermark text, or upload an image",
  accessListConflict: (conflicts) =>
    formatAccessListConflict(conflicts, sourceTranslator),
};

function linkRuleZodIssues(
  data: LinkRuleValues,
  options?: { keepExistingPassword?: boolean | undefined },
) {
  return linkRuleIssues(data, options).map((issue) => ({
    code: "custom" as const,
    message: linkRuleMessage(issue, LINK_RULE_MESSAGES),
    path: issue.path,
  }));
}

export const customFieldSchema = z.object({
  type: z.enum(CUSTOM_FIELD_TYPES),
  identifier: z
    .string()
    .min(1)
    .max(64)
    .regex(
      /^[a-z0-9_]+$/i,
      "Identifier must be letters, numbers, or underscores",
    ),
  label: z.string().min(1).max(80),
  placeholder: z.string().optional(),
  required: z.boolean().optional(),
  options: z.array(z.string()).optional(),
});

/** Meta image fields must point at a stored upload, not an arbitrary URL. */
export const serveableImage = (label: string) =>
  z
    .string()
    .max(2000)
    .refine((v) => !v || isServeableStoredImageUrl(v), {
      error: `${label} must be a hosted image URL (upload the image first)`,
    });

const baseLinkFieldsSchema = {
  emailProtected: z.boolean().optional().default(true),
  emailAuthenticated: z.boolean().optional().default(false),
  allowDownload: z.boolean().optional().default(false),
  enableNotification: z.boolean().optional(),
  enablePassword: z.boolean().optional().default(false),
  password: z.string().optional(),
  enableScreenshotProtection: z.boolean().optional().default(false),
  enableScreenFencing: z.boolean().optional().default(false),
  expiresAt: z.iso.datetime().nullish(),
  enableAllowList: z.boolean().optional().default(false),
  allowList: z.string().max(ACCESS_LIST_MAX_LENGTH).optional(),
  enableDenyList: z.boolean().optional().default(false),
  denyList: z.string().max(ACCESS_LIST_MAX_LENGTH).optional(),
  enableCustomMetaTag: z.boolean().optional().default(false),
  enableEmbed: z.boolean().optional().default(false),
  metaTitle: z.string().optional(),
  metaDescription: z.string().optional(),
  metaImage: z.string().optional(),
  metaFavicon: z.string().optional(),
  enableAgreement: z.boolean().optional().default(false),
  agreementId: z.string().optional(),
  enableIndexFile: z.boolean().optional().default(false),
  viewerUploadEnabled: z.boolean().optional().default(false),
  enableWatermark: z.boolean().optional().default(false),
  watermarkConfigId: z.string().optional(),
  watermarkText: z.string().max(WATERMARK_TEXT_MAX_LENGTH).optional(),
  watermarkImage: watermarkImageSchema.optional(),
  watermarkIsTiled: z.boolean().optional(),
  watermarkPosition: z.string().optional(),
  watermarkRotation: z.number().optional(),
  watermarkColor: z.string().optional(),
  watermarkFontSize: z.number().optional(),
  watermarkOpacity: z.number().optional(),
  watermarkFontFamily: z.string().optional(),
  watermarkApplyOn: z.enum(["both", "view", "download"]).optional(),
  enableCustomFields: z.boolean().optional().default(false),
  customFields: z.array(customFieldSchema).optional(),
  pauseWhenMuted: z.boolean().optional().default(false),
  disablePlaybackSpeedChange: z.boolean().optional().default(false),
  disableFastForward: z.boolean().optional().default(false),
  brandKitId: z.string().nullable().optional(),
  tagIds: z.array(z.uuid()).max(MAX_TAGS_PER_ENTITY).optional(),
  organizationId: organizationIdSchema.optional(),
} as const;

function createBaseLinkSchema(options?: {
  requireName?: boolean | undefined;
  maxCustomFields?: number | undefined;
  includeDocumentFields?: boolean | undefined;
  enableNotificationDefault?: boolean | undefined;
}) {
  const {
    requireName = false,
    maxCustomFields = undefined,
    includeDocumentFields = false,
    enableNotificationDefault = false,
  } = options || {};

  const customFieldsSchema = maxCustomFields
    ? z
        .array(customFieldSchema)
        .max(
          maxCustomFields,
          `Maximum ${maxCustomFields} custom fields allowed`,
        )
        .optional()
    : z.array(customFieldSchema).optional();

  const schema = z
    .object({
      ...(requireName
        ? {
            name: z.string().min(1).max(255),
          }
        : { name: z.string().max(255).optional() }),
      description: z.string().max(LINK_DESCRIPTION_MAX_LENGTH).nullish(),
      ...(includeDocumentFields
        ? {
            documentId: documentIdSchema.optional(),
            dataRoomId: dataroomIdSchema.optional(),
            isFileRequestLink: z.boolean().optional(),
          }
        : {}),
      ...baseLinkFieldsSchema,
      enableNotification: z
        .boolean()
        .optional()
        .default(enableNotificationDefault),
      customFields: customFieldsSchema,
    })
    .superRefine((data, ctx) => {
      for (const issue of linkRuleZodIssues(data)) ctx.addIssue(issue);

      if (includeDocumentFields) {
        if (!data.documentId && !data.dataRoomId && !data.isFileRequestLink) {
          ctx.addIssue({
            code: "custom",
            message: "Either documentId or dataRoomId must be provided",
            path: ["documentId"],
          });
        }
        if (data.isFileRequestLink && !data.emailProtected) {
          ctx.addIssue({
            code: "custom",
            message:
              "Collect links must have email protection enabled so you know who uploaded",
            path: ["emailProtected"],
          });
        }
        if (data.isFileRequestLink && !data.emailAuthenticated) {
          ctx.addIssue({
            code: "custom",
            message:
              "Collect links must have email authentication enabled so uploaders verify ownership",
            path: ["emailAuthenticated"],
          });
        }
      }
    });

  return schema;
}

export const linkSchema = createBaseLinkSchema({
  requireName: false,
  maxCustomFields: MAX_LINK_CUSTOM_FIELDS,
  includeDocumentFields: true,
  enableNotificationDefault: true,
});

export const createLinkPresetSchema = createBaseLinkSchema({
  requireName: true,
  maxCustomFields: MAX_LINK_CUSTOM_FIELDS,
  includeDocumentFields: false,
  enableNotificationDefault: false,
}).and(z.object({ organizationId: organizationIdSchema }));

export const updateLinkPresetSchema = z
  .object({
    id: z.string().min(1, "Link preset ID is required"),
    name: nameField(),
    ...baseLinkFieldsSchema,
    enableNotification: z.boolean().optional().default(false),
    customFields: z
      .array(customFieldSchema)
      .max(
        MAX_LINK_CUSTOM_FIELDS,
        `Maximum ${MAX_LINK_CUSTOM_FIELDS} custom fields allowed`,
      )
      .optional(),
    organizationId: organizationIdSchema,
  })
  .superRefine((data, ctx) => {
    // A blank password may mean "keep the stored one"; the write core decides
    // whether one exists.
    for (const issue of linkRuleZodIssues(data, { keepExistingPassword: true }))
      ctx.addIssue(issue);
  });
