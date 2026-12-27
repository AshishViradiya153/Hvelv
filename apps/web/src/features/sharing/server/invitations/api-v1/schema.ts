import "server-only";

import { z } from "zod";

import { linkIdSchema } from "@hvelv/shared/lib/ids";

import type { Invitation } from "@/features/sharing/server/invitations/invitations.service";

export const invitationSchema = z.object({
  campaignId: z.string(),
  linkId: linkIdSchema,
  recipientCount: z.number().int(),
  outcome: z.string(),
  scheduledAt: z.string().nullable(),
});

export function toInvitation(invitation: Invitation) {
  return {
    campaignId: invitation.campaignId,
    linkId: invitation.linkId,
    recipientCount: invitation.recipientCount,
    outcome: invitation.outcome,
    scheduledAt: invitation.scheduledAt?.toISOString() ?? null,
  };
}
