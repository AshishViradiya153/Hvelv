import { z } from "zod";

import {
  INVITATION_DISTRIBUTION_MODE_VALUES,
  INVITATION_LINK_CONTEXT_VALUES,
  INVITATION_RECIPIENT_STATUS_VALUES,
  INVITE_CAMPAIGN_STATUS_VALUES,
  type InvitationRecipientStatus,
  type InviteCampaignStatus,
} from "@hvelv/db/enums";
import { viewerInvitationItemSchema } from "@hvelv/shared/api/schemas/viewers";

import type { InviteContext } from "@/features/sharing/shared/invitations/shared.ts";

export type LinkInvitationRecipientRow = {
  id: string;
  recipientEmail: string;
  status: InvitationRecipientStatus;
  sentAt: string | null;
  lastResentAt: string | null;
  firstViewedAt: string | null;
  resendCount: number;
  campaign: { id: string; status: InviteCampaignStatus };
};

export type LinkInviteRecipientRow = LinkInvitationRecipientRow & {
  lastSentAt: string | null;
};

export type LinkInvitationCampaignRow = {
  id: string;
  status: InviteCampaignStatus;
  recipientCount: number;
  pendingRecipientCount: number;
  scheduledAt: string | null;
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type InviteCampaigns = {
  pending: LinkInvitationCampaignRow[];
  history: LinkInvitationCampaignRow[];
  /** Present while more history pages exist (keyset `after` cursor). */
  historyNextCursor?: string | null | undefined;
};

export type LinkInvitations = {
  recipients: LinkInvitationRecipientRow[];
  /** Present while more recipient pages exist (keyset `after` cursor). */
  nextCursor?: string | null | undefined;
};

export type ViewerInvitationRow = {
  id: string;
  status: InvitationRecipientStatus;
  sentAt: string | null;
  lastResentAt: string | null;
  firstViewedAt: string | null;
  resendCount: number;
  campaign: {
    status: InviteCampaignStatus;
    linkTypeContext: InviteContext;
    link: {
      id: string;
      name: string | null;
      contentName: string;
    };
  };
};

export type ViewerInvitationRowView = ViewerInvitationRow & {
  lastSentAt: string | null;
};

export type ViewerInvitations = {
  invitations: ViewerInvitationRow[];
};

const recipientStatusSchema = z.enum(INVITATION_RECIPIENT_STATUS_VALUES);
const campaignStatusSchema = z.enum(INVITE_CAMPAIGN_STATUS_VALUES);

export const linkInvitationRecipientRowSchema = z.object({
  id: z.string(),
  recipientEmail: z.string(),
  status: recipientStatusSchema,
  sentAt: z.string().nullable(),
  lastResentAt: z.string().nullable(),
  firstViewedAt: z.string().nullable(),
  resendCount: z.number(),
  campaign: z.object({ id: z.string(), status: campaignStatusSchema }),
});

export const linkInvitationCampaignRowSchema = z.object({
  id: z.string(),
  status: campaignStatusSchema,
  recipientCount: z.number(),
  pendingRecipientCount: z.number(),
  scheduledAt: z.string().nullable(),
  sentAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const inviteCampaignsSchema = z.object({
  pending: z.array(linkInvitationCampaignRowSchema),
  history: z.array(linkInvitationCampaignRowSchema),
  historyNextCursor: z.string().nullable().optional(),
});

export const inviteCampaignsResponseSchema = z
  .object({ data: inviteCampaignsSchema })
  .transform((v) => v.data);

export const linkInvitationsSchema = z.object({
  recipients: z.array(linkInvitationRecipientRowSchema),
  nextCursor: z.string().nullable().optional(),
});

export const linkInvitationsResponseSchema = z
  .object({ data: linkInvitationsSchema })
  .transform((v) => v.data);

export const viewerInvitationRowSchema = viewerInvitationItemSchema.extend({
  status: recipientStatusSchema,
  campaign: viewerInvitationItemSchema.shape.campaign.extend({
    status: campaignStatusSchema,
    linkTypeContext: z.enum(INVITATION_LINK_CONTEXT_VALUES),
  }),
});

export const viewerInvitationsSchema = z.object({
  invitations: z.array(viewerInvitationRowSchema),
});

export const viewerInvitationsResponseSchema = z
  .object({ data: viewerInvitationsSchema })
  .transform((v) => v.data);

export const invitationCampaignForEditSchema = z.object({
  id: z.string(),
  subject: z.string(),
  customMessage: z.string().nullable(),
  templateId: z.string().nullable(),
  distributionMode: z.enum(INVITATION_DISTRIBUTION_MODE_VALUES),
  sendCopyToSender: z.boolean(),
  status: campaignStatusSchema,
  scheduledAt: z.string().nullable(),
  recipientEmails: z.array(z.string()),
});

export const invitationCampaignForEditResponseSchema = z
  .object({ data: invitationCampaignForEditSchema })
  .transform((v) => v.data);

export type InvitationCampaignForEdit = {
  id: string;
  subject: string;
  customMessage: string | null;
  templateId: string | null;
  distributionMode: "SINGLE_LINK" | "PER_RECIPIENT_LINK";
  sendCopyToSender: boolean;
  status: InviteCampaignStatus;
  scheduledAt: string | null;
  recipientEmails: string[];
};
