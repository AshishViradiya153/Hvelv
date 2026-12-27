/* @license Enterprise */

import { z } from "zod";

import { LINK_TYPES, MSG_MAX_LEN } from "@/features/sharing";
import type { InviteTemplate } from "@/lib/types/inviteTemplate";

export type TemplateFormMessages = {
  nameRequired: string;
  nameTooLong: string;
  subjectRequired: string;
  subjectTooLong: string;
  messageTooLong: string;
};

export function createSchema(messages: TemplateFormMessages) {
  return z.object({
    name: z
      .string()
      .trim()
      .min(1, messages.nameRequired)
      .max(120, messages.nameTooLong),
    subject: z
      .string()
      .trim()
      .min(1, messages.subjectRequired)
      .max(200, messages.subjectTooLong),
    body: z.string().max(MSG_MAX_LEN, messages.messageTooLong),
    linkType: z.enum(LINK_TYPES),
    isDefault: z.boolean(),
  });
}

export type TemplateValues = z.infer<ReturnType<typeof createSchema>>;

const EMPTY: TemplateValues = {
  name: "",
  subject: "",
  body: "",
  linkType: "ALL",
  isDefault: false,
};

export function toFormValues(item?: InviteTemplate | null): TemplateValues {
  if (!item) {
    return EMPTY;
  }

  return {
    name: item.name,
    subject: item.subject,
    body: item.body,
    linkType: item.linkTypeContext ?? "ALL",
    isDefault: item.isDefault,
  };
}
