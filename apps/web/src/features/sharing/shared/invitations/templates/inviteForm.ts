import { z } from "zod";

import type { InviteCampaignStatus } from "@hvelv/db/enums";

import {
  applyVarsHtml,
  applyVarsText,
  emailsFromAllowList,
  MAX_SCHEDULE_LEAD_MS,
  MIN_SCHEDULE_LEAD_MS,
  MSG_MAX_LEN,
  restrictOnlyDefault,
  type InviteMode,
  type SendMode,
} from "@/features/sharing/shared/invitations/shared.ts";

export type WizardStep = "recipients" | "message" | "review" | "done";

export type SendOutcome = "sent" | "draft" | "scheduled";

export type InviteValues = {
  recipientEmails: string[];
  subject: string;
  customMessage: string;
  distributionMode: InviteMode;
  restrictOnly: boolean;
  sendCopyToSender: boolean;
  templateId: string | null;
  sendMode: SendMode;
  scheduledAt: string;
};

export type FormMessages = {
  recipientsRequired: string;
  subjectRequired: string;
  messageTooLong: string;
  scheduleRequired: string;
  scheduleInvalid: string;
  scheduleTooSoon: string;
  scheduleTooFar: string;
};

export function mergeEmails(current: string[], incoming: string[]): string[] {
  return emailsFromAllowList([...current, ...incoming]);
}

type InviteTemplateDefaults = {
  id: string;
  subject: string;
  body: string;
  isDefault: boolean | null;
  linkTypeContext?: string | null | undefined;
};

function pickDefaultTemplate(templates: InviteTemplateDefaults[]) {
  const defaults = templates.filter((item) => item.isDefault);
  if (defaults.length === 0) return null;

  return (
    defaults.find((item) => item.linkTypeContext) ??
    defaults.find((item) => !item.linkTypeContext) ??
    defaults[0]
  );
}

export function formFromCampaign(
  campaign: {
    subject: string;
    customMessage: string | null;
    distributionMode: InviteMode;
    sendCopyToSender: boolean;
    templateId: string | null;
    status: InviteCampaignStatus;
    scheduledAt: string | null;
    recipientEmails: string[];
  },
  options?: {
    duplicate?: boolean | undefined;
    allowList?: string[] | undefined;
  },
): InviteValues {
  const sendMode: SendMode = options?.duplicate
    ? "draft"
    : campaign.status === "SCHEDULED"
      ? "schedule"
      : "draft";

  return {
    recipientEmails: campaign.recipientEmails,
    subject: campaign.subject,
    customMessage: campaign.customMessage ?? "",
    distributionMode: campaign.distributionMode,
    restrictOnly: restrictOnlyDefault(options?.allowList ?? []),
    sendCopyToSender: campaign.sendCopyToSender,
    templateId: campaign.templateId,
    sendMode,
    scheduledAt: options?.duplicate ? "" : (campaign.scheduledAt ?? ""),
  };
}

export function formDefaults(params: {
  initialRecipients: string[];
  initialSubject: string;
  distributionMode?: InviteMode | undefined;
  allowList?: string[] | undefined;
  organizationName: string;
  contentLabel: string;
  templates: InviteTemplateDefaults[];
}): InviteValues {
  const defaults = defaultValues({
    recipientEmails: params.initialRecipients,
    subject: params.initialSubject,
    distributionMode: params.distributionMode ?? "SINGLE_LINK",
    restrictOnly: restrictOnlyDefault(params.allowList ?? []),
  });

  const defaultTemplate = pickDefaultTemplate(params.templates);
  if (!defaultTemplate) return defaults;

  defaults.templateId = defaultTemplate.id;
  defaults.subject = applyVarsText(defaultTemplate.subject, {
    organizationName: params.organizationName,
    contentName: params.contentLabel,
  });
  defaults.customMessage = applyVarsHtml(defaultTemplate.body, {
    organizationName: params.organizationName,
    contentName: params.contentLabel,
  });

  return defaults;
}

function defaultValues(overrides?: Partial<InviteValues>): InviteValues {
  return {
    recipientEmails: [],
    subject: "",
    customMessage: "",
    distributionMode: "SINGLE_LINK",
    restrictOnly: true,
    sendCopyToSender: false,
    templateId: null,
    sendMode: "now",
    scheduledAt: "",
    ...overrides,
  };
}

export function createSchema(messages: FormMessages) {
  return z
    .object({
      recipientEmails: z.array(z.string()).min(1, messages.recipientsRequired),
      subject: z.string().trim().min(1, messages.subjectRequired),
      customMessage: z.string().max(MSG_MAX_LEN, messages.messageTooLong),
      distributionMode: z.enum(["SINGLE_LINK", "PER_RECIPIENT_LINK"]),
      restrictOnly: z.boolean(),
      sendCopyToSender: z.boolean(),
      templateId: z.string().nullable(),
      sendMode: z.enum(["now", "draft", "schedule"]),
      scheduledAt: z.string(),
    })
    .superRefine((data, ctx) => {
      if (data.sendMode !== "schedule") return;

      if (!data.scheduledAt) {
        ctx.addIssue({
          code: "custom",
          message: messages.scheduleRequired,
          path: ["scheduledAt"],
        });
        return;
      }

      const scheduledAt = new Date(data.scheduledAt);
      if (Number.isNaN(scheduledAt.getTime())) {
        ctx.addIssue({
          code: "custom",
          message: messages.scheduleInvalid,
          path: ["scheduledAt"],
        });
        return;
      }

      if (scheduledAt.getTime() < Date.now() + MIN_SCHEDULE_LEAD_MS) {
        ctx.addIssue({
          code: "custom",
          message: messages.scheduleTooSoon,
          path: ["scheduledAt"],
        });
        return;
      }

      if (scheduledAt.getTime() > Date.now() + MAX_SCHEDULE_LEAD_MS) {
        ctx.addIssue({
          code: "custom",
          message: messages.scheduleTooFar,
          path: ["scheduledAt"],
        });
      }
    });
}

export const inviteStepFields = {
  recipients: ["recipientEmails"] as const,
  message: ["subject", "customMessage"] as const,
};

export function toScheduleIso(values: InviteValues): string | null {
  return values.sendMode === "schedule" && values.scheduledAt
    ? values.scheduledAt
    : null;
}
