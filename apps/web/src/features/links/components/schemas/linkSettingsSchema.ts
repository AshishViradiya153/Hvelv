import { msg } from "@lingui/core/macro";
import * as z from "zod";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { MAX_LINK_CUSTOM_FIELDS } from "@hvelv/shared/lib/linkCustomFields";
import { WATERMARK_FONT_FAMILIES } from "@hvelv/shared/lib/watermarkFonts";

import {
  linkRuleIssues,
  linkRuleMessage,
} from "@/features/links/shared/utils/linkRuleIssues.ts";
import { linkRuleMessages } from "@/features/links/shared/utils/linkRuleMessages.ts";
import { watermarkImageSchema } from "@/lib/utils/watermark/watermarkConfigSchemas";

const fieldTypeRequired = msg`Field type is required`;
const identifierRequired = msg`Identifier is required`;
const identifierTooLong = msg`Identifier is too long`;
const labelRequired = msg`Label is required`;
const labelTooLong = msg`Label is too long`;
const maxCustomFields = msg`Maximum 3 custom fields allowed`;

/** Settings shared by links and presets (a preset is a link template). */
export function linkSettingsFields(translate: MsgTr) {
  return {
    brandKitId: z.string().optional(),
    tagIds: z.array(z.string()).optional(),
    emailProtected: z.boolean(),
    emailAuthenticated: z.boolean(),
    allowDownload: z.boolean(),
    enableNotification: z.boolean(),
    enablePassword: z.boolean(),
    password: z.string().optional(),
    enableScreenshotProtection: z.boolean(),
    enableScreenFencing: z.boolean(),
    enableSearch: z.boolean(),
    expiresAt: z.string().optional(),
    enableAllowList: z.boolean(),
    allowList: z.string().optional(),
    enableDenyList: z.boolean(),
    denyList: z.string().optional(),
    enableCustomMetaTag: z.boolean(),
    enableEmbed: z.boolean(),
    metaTitle: z.string().optional(),
    metaDescription: z.string().optional(),
    metaImage: z.string().optional(),
    metaFavicon: z.string().optional(),
    enableAgreement: z.boolean(),
    agreementId: z.string().optional(),
    enableWatermark: z.boolean(),
    watermarkConfigId: z.string().optional(),
    watermarkText: z.string().optional(),
    watermarkImage: watermarkImageSchema.optional(),
    watermarkIsTiled: z.boolean().optional(),
    watermarkPosition: z.string().optional(),
    watermarkRotation: z.number().optional(),
    watermarkColor: z.string().optional(),
    watermarkFontSize: z.number().optional(),
    watermarkOpacity: z.number().optional(),
    watermarkFontFamily: z.enum(WATERMARK_FONT_FAMILIES).optional(),
    watermarkApplyOn: z.enum(["both", "view", "download"]).optional(),
    enableCustomFields: z.boolean(),
    customFields: z
      .array(
        z.object({
          type: z.string().min(1, translate(fieldTypeRequired)),
          identifier: z
            .string()
            .min(1, translate(identifierRequired))
            .max(64, translate(identifierTooLong)),
          label: z
            .string()
            .min(1, translate(labelRequired))
            .max(80, translate(labelTooLong)),
          placeholder: z.string().optional(),
          required: z.boolean().optional(),
          options: z.array(z.string()).optional(),
        }),
      )
      .max(MAX_LINK_CUSTOM_FIELDS, translate(maxCustomFields))
      .optional(),
    pauseWhenMuted: z.boolean(),
    disablePlaybackSpeedChange: z.boolean(),
    disableFastForward: z.boolean(),
  };
}

/** Form values every link-settings form (link + preset) carries. */
export type LinkSettingsValues = z.infer<
  z.ZodObject<ReturnType<typeof linkSettingsFields>>
>;

/** The cross-field link rules (password, agreement, lists, custom fields). */
export function withLinkRules<
  T extends ReturnType<typeof linkSettingsFields> & z.ZodRawShape,
>(
  shape: T,
  translate: MsgTr,
  options?: { keepExistingPassword?: boolean | undefined },
) {
  const messages = linkRuleMessages(translate);
  return z.object(shape).superRefine((data, ctx) => {
    for (const issue of linkRuleIssues(data, {
      keepExistingPassword: options?.keepExistingPassword,
    })) {
      ctx.addIssue({
        code: "custom",
        message: linkRuleMessage(issue, messages),
        path: issue.path,
      });
    }
  });
}
