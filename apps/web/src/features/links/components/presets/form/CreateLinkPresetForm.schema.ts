import { msg } from "@lingui/core/macro";
import * as z from "zod";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import {
  linkSettingsFields,
  withLinkRules,
} from "@/features/links/components/schemas/linkSettingsSchema";

const nameRequired = msg`Name is required`;
const nameTooLong = msg`Name is too long`;

export function createLinkPresetSchema(
  translate: MsgTr,
  options?: { keepExistingPassword?: boolean | undefined },
) {
  return withLinkRules(
    {
      ...linkSettingsFields(translate),
      name: z
        .string()
        .min(1, translate(nameRequired))
        .max(255, translate(nameTooLong)),
      viewerUploadEnabled: z.boolean(),
      enableIndexFile: z.boolean(),
    },
    translate,
    options,
  );
}
