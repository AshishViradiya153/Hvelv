"use server";

import { z } from "zod";

import { and, db, eq, inArray } from "@hvelv/db";
import { LinkInvitationCampaign } from "@hvelv/db/schema";
import { optionalEmailSubjectSchema } from "@hvelv/emails/lib/subject";
import { linkIdSchema, organizationIdSchema } from "@hvelv/shared/lib/ids";

import { type ApiActor } from "@/features/auth/server/api-key/actor";
import {
  withActionAuthAndOrg,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { contentScopeForRole, isAdmin } from "@/features/auth/shared/roles";
import { featureAllowed } from "@/features/billing/server/assertPlanLimit";
import {
  deleteCampaign as removeCampaign,
  deleteRecipient as removeRecipient,
} from "@/features/sharing/server/invitations/access/deleteRecords";
import {
  revokeCampaignAccess,
  revokeRecipient,
} from "@/features/sharing/server/invitations/access/revokeAccess";
import { dispatchCampaignOutcome } from "@/features/sharing/server/invitations/campaigns/dispatchCampaign";
import {
  launchCampaign,
  retryCampaign,
} from "@/features/sharing/server/invitations/campaigns/launchCampaign";
import { createCampaign } from "@/features/sharing/server/invitations/campaigns/orchestrator";
import { clearCampaignSchedule } from "@/features/sharing/server/invitations/campaigns/scheduleCampaign";
import { updateCampaign } from "@/features/sharing/server/invitations/campaigns/updateCampaign";
import { deliverEmail } from "@/features/sharing/server/invitations/email/deliverEmail";
import { loadLink } from "@/features/sharing/server/invitations/invitations.service";
import { recipientInOrg } from "@/features/sharing/server/invitations/recipients/recipientLookup";
import {
  canRemind,
  canRevoke,
  canSendReminder,
  isStaleSending,
  MSG_MAX_LEN,
  PENDING_STATUSES,
} from "@/features/sharing/shared/invitations/shared";
import { clearLinkAuth } from "@/features/viewer/server/utils/tokens/invalidateLinkAuth";
import { firstZodMessage } from "@/lib/api/errors";
import { enforceRateLimit } from "@/lib/api/rateLimit";
import {
  auditInvitation,
  INVITATION_ACT,
} from "@/lib/audit/dataroomInvitationAudit";
import { andAll } from "@/lib/db/sqlPredicates";

const sendInvitationsSchema = z.object({
  linkId: linkIdSchema,
  organizationId: organizationIdSchema,
  recipientEmails: z
    .array(z.email("Enter a valid email address").max(320))
    .min(1, "Add at least one recipient")
    .max(500, "Send to at most 500 recipients at a time"),
  subject: optionalEmailSubjectSchema,
  customMessage: z
    .string()
    .max(MSG_MAX_LEN, "Message is too long")
    .optional()
    .nullable(),
  templateId: z.string().optional().nullable(),
  distributionMode: z
    .enum(["SINGLE_LINK", "PER_RECIPIENT_LINK"])
    .default("SINGLE_LINK"),
  restrictOnly: z.boolean().optional().default(false),
  sendCopyToSender: z.boolean().optional(),
  sendMode: z.enum(["now", "draft", "schedule"]).default("now"),
  scheduledAt: z.iso.datetime().optional().nullable(),
  // Consumed by the action middleware idempotency layer (not forwarded).
  idempotencyKey: z.string().max(255).optional(),
});

const INVITES_PLAN_ERROR =
  "Email invitations require the Advanced plan. Upgrade to send invitations.";

async function assertInviteBudget(
  organizationId: string,
  userId: string,
): Promise<void> {
  await enforceRateLimit({
    namespace: "internal",
    identifier: `${organizationId}:${userId}`,
    bucket: "link-invitations",
    limit: 20,
    windowSeconds: 600,
    failClosed: true,
  });
}

type InviteActor = {
  user: { name?: string | null | undefined; email: string };
};

/** The fields every campaign write shares; create adds link/author, update adds the id. */
function campaignFields(
  parsed: z.infer<typeof sendInvitationsSchema>,
  actor: InviteActor,
) {
  return {
    senderName: actor.user.name ?? actor.user.email,
    recipientEmails: parsed.recipientEmails,
    subject: parsed.subject ?? "",
    customMessage: parsed.customMessage,
    templateId: parsed.templateId,
    distributionMode: parsed.distributionMode,
    restrictOnly: parsed.restrictOnly,
    sendCopyToSender: parsed.sendCopyToSender,
    sendMode: parsed.sendMode,
    scheduledAt: parsed.scheduledAt ? new Date(parsed.scheduledAt) : null,
  };
}

function inviteActor(context: OrgActionContext): ApiActor {
  return {
    organizationId: context.organization.id,
    userId: context.user.id,
    role: context.organizationMember.role,
    scope: contentScopeForRole(context.role),
    dataroomIds: null,
    linkIds: null,
  };
}

/** Campaign/recipient ops route through the same scoped loadLink gate as
 * the session/v1 invitation services (link narrowing + room + doc scope). */
async function linkVisibleToInviteActor(
  context: OrgActionContext,
  linkId: string,
): Promise<boolean> {
  return Boolean(await loadLink(inviteActor(context), linkId));
}

async function campaignVisibleToInviteActor(
  context: OrgActionContext,
  campaignId: string,
): Promise<boolean> {
  const campaign = await db.query.LinkInvitationCampaign.findFirst({
    columns: { id: true, linkId: true },
    where: { id: campaignId, organizationId: context.organization.id },
  });
  if (!campaign) return false;
  return linkVisibleToInviteActor(context, campaign.linkId);
}

async function recipientVisibleToInviteActor(
  context: OrgActionContext,
  recipientId: string,
): Promise<boolean> {
  const recipient = await db.query.LinkInvitationRecipient.findFirst({
    columns: { id: true },
    where: recipientInOrg(recipientId, context.organization.id),
    with: {
      LinkInvitationCampaign: { columns: { linkId: true } },
    },
  });
  if (!recipient) return false;
  return linkVisibleToInviteActor(
    context,
    recipient.LinkInvitationCampaign.linkId,
  );
}

async function deliverInvitation(
  args: Parameters<typeof deliverEmail>[0],
  failure: string,
): Promise<
  { success: true; data: { ok: true } } | { success: false; error: string }
> {
  const result = await deliverEmail(args);
  return result.success
    ? { success: true, data: { ok: true } }
    : { success: false, error: result.error ?? failure };
}

export const sendLinkInvitations = withActionAuthAndOrg<
  z.infer<typeof sendInvitationsSchema>,
  {
    recipientCount: number;
    outcome: "sent" | "draft" | "scheduled";
    scheduledAt: string | null;
  }
>(
  async (context, params) => {
    const parsed = sendInvitationsSchema.safeParse(params);
    if (!parsed.success) {
      return { success: false, error: firstZodMessage(parsed.error) };
    }

    const organizationId = context.organization.id;

    if (!(await featureAllowed(organizationId, "emailInvites"))) {
      return { success: false, error: INVITES_PLAN_ERROR };
    }
    if (!(await linkVisibleToInviteActor(context, parsed.data.linkId))) {
      return { success: false, error: "Link not found" };
    }
    if (parsed.data.restrictOnly && !isAdmin(context.role)) {
      return {
        success: false,
        error: "You do not have permission to restrict this link to invitees.",
      };
    }

    await assertInviteBudget(organizationId, context.user.id);

    const result = await createCampaign({
      organizationId,
      linkId: parsed.data.linkId,
      sentByUserId: context.user.id,
      ...campaignFields(parsed.data, context),
    });

    if (!result.success) {
      return {
        success: false,
        error: result.error,
        ...(result.code ? { code: result.code } : {}),
      };
    }

    return dispatchCampaignOutcome(result.data);
  },
  { minRole: "member" },
);

const updateInvitationsSchema = sendInvitationsSchema.extend({
  campaignId: z.string().min(1, "Campaign is required"),
});

export const updateInviteCampaign = withActionAuthAndOrg<
  z.infer<typeof updateInvitationsSchema>,
  {
    recipientCount: number;
    outcome: "sent" | "draft" | "scheduled";
    scheduledAt: string | null;
  }
>(
  async (context, params) => {
    const parsed = updateInvitationsSchema.safeParse(params);
    if (!parsed.success) {
      return { success: false, error: firstZodMessage(parsed.error) };
    }

    const organizationId = context.organization.id;

    // Editing (and re-sending) invites is a paid capability, same as creating them
    // - otherwise a downgraded org could add recipients while create is gated.
    if (!(await featureAllowed(organizationId, "emailInvites"))) {
      return { success: false, error: INVITES_PLAN_ERROR };
    }

    if (
      !(await campaignVisibleToInviteActor(context, parsed.data.campaignId))
    ) {
      return { success: false, error: "Campaign not found" };
    }
    if (parsed.data.restrictOnly && !isAdmin(context.role)) {
      return {
        success: false,
        error: "You do not have permission to restrict this link to invitees.",
      };
    }

    await assertInviteBudget(organizationId, context.user.id);

    const result = await updateCampaign({
      campaignId: parsed.data.campaignId,
      organizationId,
      ...campaignFields(parsed.data, context),
    });

    if (!result.success) {
      return {
        success: false,
        error: result.error,
        ...(result.code ? { code: result.code } : {}),
      };
    }

    return dispatchCampaignOutcome(result.data);
  },
  { minRole: "member" },
);

export const launchInviteCampaign = withActionAuthAndOrg<
  { campaignId: string; organizationId: string },
  { ok: true }
>(
  async (context, params) => {
    if (!(await featureAllowed(context.organization.id, "emailInvites"))) {
      return { success: false, error: INVITES_PLAN_ERROR };
    }
    if (!(await campaignVisibleToInviteActor(context, params.campaignId))) {
      return { success: false, error: "Campaign not found" };
    }
    await assertInviteBudget(context.organization.id, context.user.id);

    const result = await launchCampaign(params.campaignId);
    if (!result.success) {
      return { success: false, error: result.error ?? "Send failed" };
    }

    return { success: true, data: { ok: true } };
  },
  { minRole: "member" },
);

export const retryInviteCampaign = withActionAuthAndOrg<
  { campaignId: string; organizationId: string },
  { ok: true; count: number }
>(
  async (context, params) => {
    if (!(await featureAllowed(context.organization.id, "emailInvites"))) {
      return { success: false, error: INVITES_PLAN_ERROR };
    }
    if (!(await campaignVisibleToInviteActor(context, params.campaignId))) {
      return { success: false, error: "Campaign not found" };
    }
    await assertInviteBudget(context.organization.id, context.user.id);

    const result = await retryCampaign(params.campaignId);
    if (!result.success) {
      return { success: false, error: result.error ?? "Retry failed" };
    }

    return {
      success: true,
      data: { ok: true, count: result.count ?? 0 },
    };
  },
  { minRole: "member" },
);

export const cancelInviteCampaign = withActionAuthAndOrg<
  { campaignId: string; organizationId: string },
  { ok: true }
>(
  async (context, params) => {
    const campaign = await db.query.LinkInvitationCampaign.findFirst({
      columns: { id: true, status: true, updatedAt: true, triggerRunId: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, params.campaignId),
            eq(t.organizationId, context.organization.id),
            inArray(t.status, [...PENDING_STATUSES]),
          ),
      },
    });

    // Stale async sends can also be cancelled out of SENDING.
    const stale =
      !campaign &&
      (await db.query.LinkInvitationCampaign.findFirst({
        columns: {
          id: true,
          status: true,
          updatedAt: true,
          triggerRunId: true,
        },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.id, params.campaignId),
              eq(t.organizationId, context.organization.id),
              eq(t.status, "SENDING"),
            ),
        },
      }));

    if (
      !campaign &&
      !(stale && isStaleSending(stale.status, stale.updatedAt))
    ) {
      return { success: false, error: "Campaign not found" };
    }
    if (!(await campaignVisibleToInviteActor(context, params.campaignId))) {
      return { success: false, error: "Campaign not found" };
    }

    const triggerRunId =
      campaign?.triggerRunId ?? (stale ? stale.triggerRunId : null);

    const parentLinkId = await db.transaction(async (tx) => {
      const revoked = await revokeCampaignAccess(tx, params.campaignId);
      await tx
        .update(LinkInvitationCampaign)
        .set({
          status: "CANCELLED",
          scheduledAt: null,
          triggerRunId: null,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(LinkInvitationCampaign.id, params.campaignId),
            eq(LinkInvitationCampaign.organizationId, context.organization.id),
          ),
        );
      return revoked.linkId;
    });
    // After commit: a failed transaction must not leave a cancelled run with
    // a still-scheduled campaign.
    await clearCampaignSchedule(params.campaignId, triggerRunId);
    if (parentLinkId) {
      auditInvitation({
        organizationId: context.organization.id,
        linkId: parentLinkId,
        campaignId: params.campaignId,
        actorUserId: context.user.id,
        action: INVITATION_ACT.revoked,
        metadata: { scope: "campaign" },
      });
      await clearLinkAuth(parentLinkId);
    }

    return { success: true, data: { ok: true } };
  },
  { minRole: "member" },
);

export const resendLinkInvitation = withActionAuthAndOrg<
  { recipientId: string; organizationId: string },
  { ok: true }
>(
  async (context, params) => {
    if (!(await featureAllowed(context.organization.id, "emailInvites"))) {
      return { success: false, error: INVITES_PLAN_ERROR };
    }
    if (!(await recipientVisibleToInviteActor(context, params.recipientId))) {
      return { success: false, error: "Invitation not found" };
    }
    await assertInviteBudget(context.organization.id, context.user.id);
    return deliverInvitation(
      {
        recipientId: params.recipientId,
        organizationId: context.organization.id,
        isResend: true,
        requireResendable: true,
      },
      "Resend failed",
    );
  },
  { minRole: "member" },
);

export const revokeLinkInvitation = withActionAuthAndOrg<
  { recipientId: string; organizationId: string },
  { ok: true }
>(
  async (context, params) => {
    const recipient = await db.query.LinkInvitationRecipient.findFirst({
      columns: {
        id: true,
        campaignId: true,
        status: true,
        recipientEmail: true,
        childLinkId: true,
      },
      where: recipientInOrg(params.recipientId, context.organization.id),
      with: {
        LinkInvitationCampaign: {
          columns: {
            distributionMode: true,
            linkId: true,
          },
        },
      },
    });

    if (!recipient) {
      return { success: false, error: "Invitation not found" };
    }
    if (
      !(await linkVisibleToInviteActor(
        context,
        recipient.LinkInvitationCampaign.linkId,
      ))
    ) {
      return { success: false, error: "Invitation not found" };
    }
    if (!canRevoke(recipient.status)) {
      return { success: false, error: "Already revoked" };
    }

    await db.transaction(async (tx) => {
      await revokeRecipient(tx, {
        recipientId: recipient.id,
        recipientEmail: recipient.recipientEmail,
        childLinkId: recipient.childLinkId,
        distributionMode: recipient.LinkInvitationCampaign.distributionMode,
        parentLinkId: recipient.LinkInvitationCampaign.linkId,
      });
    });

    auditInvitation({
      organizationId: context.organization.id,
      linkId: recipient.LinkInvitationCampaign.linkId,
      campaignId: recipient.campaignId,
      actorUserId: context.user.id,
      action: INVITATION_ACT.revoked,
      metadata: {
        scope: "recipient",
        recipientId: recipient.id,
        recipientEmail: recipient.recipientEmail,
      },
    });

    return { success: true, data: { ok: true } };
  },
  { minRole: "member" },
);

export const remindLinkInvitation = withActionAuthAndOrg<
  { recipientId: string; organizationId: string },
  { ok: true }
>(
  async (context, params) => {
    if (!(await featureAllowed(context.organization.id, "emailInvites"))) {
      return { success: false, error: INVITES_PLAN_ERROR };
    }
    await assertInviteBudget(context.organization.id, context.user.id);
    const recipient = await db.query.LinkInvitationRecipient.findFirst({
      columns: {
        id: true,
        status: true,
        firstViewedAt: true,
        sentAt: true,
        lastResentAt: true,
        bouncedAt: true,
        complainedAt: true,
      },
      where: recipientInOrg(params.recipientId, context.organization.id),
    });

    if (!recipient) {
      return { success: false, error: "Invitation not found" };
    }
    if (!(await recipientVisibleToInviteActor(context, params.recipientId))) {
      return { success: false, error: "Invitation not found" };
    }
    const undeliverableAt =
      recipient.bouncedAt ?? recipient.complainedAt ?? null;
    if (
      !canRemind(recipient.status, recipient.firstViewedAt, undeliverableAt)
    ) {
      return { success: false, error: "Cannot remind this recipient" };
    }
    if (
      !canSendReminder(
        recipient.status,
        recipient.firstViewedAt,
        recipient.sentAt,
        recipient.lastResentAt,
        Date.now(),
        undeliverableAt,
      )
    ) {
      return {
        success: false,
        error: "Reminder is available 30 minutes after the last email was sent",
      };
    }

    return deliverInvitation(
      {
        recipientId: params.recipientId,
        organizationId: context.organization.id,
        isReminder: true,
      },
      "Reminder failed",
    );
  },
  { minRole: "member" },
);

export const deleteInviteCampaign = withActionAuthAndOrg<
  { campaignId: string; organizationId: string },
  { ok: true }
>(
  async (context, params) => {
    if (!(await campaignVisibleToInviteActor(context, params.campaignId))) {
      return { success: false, error: "Campaign not found" };
    }
    const result = await removeCampaign({
      campaignId: params.campaignId,
      organizationId: context.organization.id,
      actorUserId: context.user.id,
    });

    if (!result.success) {
      return { success: false, error: result.error ?? "Delete failed" };
    }

    return { success: true, data: { ok: true } };
  },
  { minRole: "member" },
);

export const deleteInviteRecipient = withActionAuthAndOrg<
  { recipientId: string; organizationId: string },
  { ok: true }
>(
  async (context, params) => {
    if (!(await recipientVisibleToInviteActor(context, params.recipientId))) {
      return { success: false, error: "Invitation not found" };
    }
    const result = await removeRecipient({
      recipientId: params.recipientId,
      organizationId: context.organization.id,
      actorUserId: context.user.id,
    });

    if (!result.success) {
      return { success: false, error: result.error ?? "Delete failed" };
    }

    return { success: true, data: { ok: true } };
  },
  { minRole: "member" },
);
