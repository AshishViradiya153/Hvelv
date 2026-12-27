import { msg } from "@lingui/core/macro";
import * as z from "zod";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { LINK_DESCRIPTION_MAX_LENGTH } from "@/features/links/shared/status/linkDescription.ts";
import { validateLinkSlug } from "@/features/links/shared/utils/linkSlugValidation.ts";

import { linkSettingsFields, withLinkRules } from "./linkSettingsSchema";

const nameTooLong = msg`Name is too long`;
const descriptionTooLong = msg`Description is too long`;
const invalidSlugFormat = msg`Invalid slug format`;

export function createLinkSchema(
  translate: MsgTr,
  options?: { keepExistingPassword?: boolean | undefined },
) {
  return withLinkRules(
    {
      ...linkSettingsFields(translate),
      name: z.string().max(255, translate(nameTooLong)).optional(),
      description: z
        .string()
        .max(LINK_DESCRIPTION_MAX_LENGTH, translate(descriptionTooLong))
        .optional(),
      presetId: z.string().optional(),
      groupId: z.string().optional(),
      viewOrientation: z.enum(["HORIZONTAL", "VERTICAL"]).optional(),
      domainId: z.string().nullable().optional(),
      key: z
        .string()
        .optional()
        .refine(
          (value) =>
            !value ||
            value.trim().length === 0 ||
            validateLinkSlug(value) === null,
          { error: translate(invalidSlugFormat) },
        ),
      enableIndexFile: z.boolean().optional(),
    },
    translate,
    options,
  );
}
