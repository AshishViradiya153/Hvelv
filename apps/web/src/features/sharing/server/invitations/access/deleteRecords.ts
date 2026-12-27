import {
  auditInvitation,
  INVITATION_ACT,
} from "@/lib/audit/dataroomInvitationAudit";

import "server-only";

import { db, eq, exists, sql } from "@hvelv/db";
import {
  LinkInvitationCampaign,
  LinkInvitationRecipient,
} from "@hvelv/db/schema";

import { clearCampaignSchedule } from "@/features/sharing/server/invitations/campaigns/scheduleCampaign";
import {
  canDeleteCampaign,
  isStaleSending,
  PENDING_STATUSES,
} from "@/features/sharing/shared/invitations/shared.ts";
import { clearLinkAuth } from "@/features/viewer/server";
import { andAll } from "@/lib/db/sqlPredicates";

import { deactivateChildLinks } from "./childLink";
import { revokeCampaignAccess, revokeRecipient } from "./revokeAccess";

export async function deleteCampaign(args: {
  campaignId: string;
  organizationId: string;
  actorUserId?: string | undefined;
}): Promise<{ success: boolean; error?: string | undefined }> {
  const campaign = await db.query.LinkInvitationCampaign.findFirst({
    columns: {
      id: true,
      status: true,
      updatedAt: true,
      triggerRunId: true,
      linkId: true,
      sentByUserId: true,
    },
    where: { id: args.campaignId, organizationId: args.organizationId },
  });

  if (!campaign) {
    return { success: false, error: "Campaign not found" };
  }

  if (
    !canDeleteCampaign(campaign.status) &&
    !isStaleSending(campaign.status, campaign.updatedAt)
  ) {
    return {
      success: false,
      error: "Cannot delete a campaign while it is still sending",
    };
  }

  const recipients = await db.query.LinkInvitationRecipient.findMany({
    columns: { childLinkId: true },
    where: { campaignId: campaign.id },
  });

  const childLinkIds = recipients
    .map((recipient) => recipient.childLinkId)
    .filter((id): id is string => Boolean(id));

  let parentLinkId: string | null = null;
  const readParentLinkId = (): string | null => parentLinkId;
  let policyChanged = false;
  const readPolicyChanged = (): boolean => policyChanged;
  try {
    await db.transaction(async (tx) => {
      // Re-check deletability under the row lock: a launch committing
      // between the snapshot gate and here must not lose its campaign.
      const [locked] = await tx
        .select({
          status: LinkInvitationCampaign.status,
          updatedAt: LinkInvitationCampaign.updatedAt,
        })
        .from(LinkInvitationCampaign)
        .where(eq(LinkInvitationCampaign.id, campaign.id))
        .for("update")
        .limit(1);
      if (
        !locked ||
        (!canDeleteCampaign(locked.status) &&
          !isStaleSending(locked.status, locked.updatedAt))
      ) {
        throw new Error("campaign-now-sending");
      }
      const revoked = await revokeCampaignAccess(tx, campaign.id);
      parentLinkId = revoked.linkId;
      policyChanged = revoked.changed;
      await deactivateChildLinks(tx, childLinkIds);
      await tx
        .delete(LinkInvitationCampaign)
        .where(eq(LinkInvitationCampaign.id, campaign.id));
    });
  } catch (error) {
    if (error instanceof Error && error.message === "campaign-now-sending") {
      return {
        success: false,
        error: "Cannot delete a campaign while it is still sending",
      };
    }
    throw error;
  }
  // Clear the schedule only after the delete committed: clearing first
  // would strand a still-pending campaign if the transaction rolled back.
  // The row is gone now, so cancel via the captured run id.
  if ((PENDING_STATUSES as readonly string[]).includes(campaign.status)) {
    await clearCampaignSchedule(campaign.id, campaign.triggerRunId);
  }
  const policyChangedNow = readPolicyChanged();
  const parentLinkIdNow = readParentLinkId();
  if (policyChangedNow && parentLinkIdNow) await clearLinkAuth(parentLinkIdNow);

  auditInvitation({
    organizationId: args.organizationId,
    linkId: campaign.linkId,
    campaignId: campaign.id,
    actorUserId: args.actorUserId ?? campaign.sentByUserId ?? undefined,
    action: INVITATION_ACT.deleted,
    metadata: { scope: "campaign" },
  });

  return { success: true };
}

export async function deleteRecipient(args: {
  recipientId: string;
  organizationId: string;
  actorUserId?: string | undefined;
}): Promise<{ success: boolean; error?: string | undefined }> {
  const recipient = await db.query.LinkInvitationRecipient.findFirst({
    columns: {
      id: true,
      campaignId: true,
      childLinkId: true,
      recipientEmail: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, args.recipientId),
          exists(
            sql`(select 1 from ${LinkInvitationCampaign} where ${LinkInvitationCampaign.id} = ${t.campaignId} and ${LinkInvitationCampaign.organizationId} = ${args.organizationId})`,
          ),
        ),
    },
    with: {
      LinkInvitationCampaign: {
        columns: {
          status: true,
          distributionMode: true,
          linkId: true,
          sentByUserId: true,
        },
      },
    },
  });

  if (!recipient) {
    return { success: false, error: "Invitation not found" };
  }

  if (!canDeleteCampaign(recipient.LinkInvitationCampaign.status)) {
    const fresh = await db.query.LinkInvitationCampaign.findFirst({
      columns: { status: true, updatedAt: true },
      where: { id: recipient.campaignId },
    });
    if (!fresh || !isStaleSending(fresh.status, fresh.updatedAt)) {
      return {
        success: false,
        error: "Cannot delete a recipient while the campaign is sending",
      };
    }
  }

  let parentLinkId: string | null = null;
  const readParentLinkId = (): string | null => parentLinkId;
  let campaignDeleted = false;
  const readCampaignDeleted = (): boolean => campaignDeleted;
  // Captured under the row lock: the campaign row is deleted below when the
  // last recipient goes, so re-reading it after commit would find nothing
  // and orphan the delayed Trigger run.
  let scheduledRunId: string | null = null;
  const readScheduledRunId = (): string | null => scheduledRunId;
  let stateChanged = false;
  const readStateChanged = (): boolean => stateChanged;
  await db.transaction(async (tx) => {
    await tx
      .select({ id: LinkInvitationCampaign.id })
      .from(LinkInvitationCampaign)
      .where(eq(LinkInvitationCampaign.id, recipient.campaignId))
      .for("update");
    // Re-read under the lock: a concurrent launch/update may have landed
    // between the snapshot above and this transaction.
    const freshCampaign = await tx.query.LinkInvitationCampaign.findFirst({
      columns: {
        status: true,
        distributionMode: true,
        linkId: true,
        updatedAt: true,
        triggerRunId: true,
      },
      where: { id: recipient.campaignId },
    });
    if (
      !freshCampaign ||
      !canDeleteCampaign(freshCampaign.status, freshCampaign.updatedAt)
    ) {
      stateChanged = true;
      return;
    }
    const invitationCampaign = freshCampaign;
    scheduledRunId = invitationCampaign.triggerRunId;
    parentLinkId = invitationCampaign.linkId;
    await revokeRecipient(tx, {
      recipientId: recipient.id,
      recipientEmail: recipient.recipientEmail,
      childLinkId: recipient.childLinkId,
      distributionMode: invitationCampaign.distributionMode,
      parentLinkId: invitationCampaign.linkId,
    });

    await tx
      .delete(LinkInvitationRecipient)
      .where(eq(LinkInvitationRecipient.id, recipient.id));

    const remaining = await tx.$count(
      LinkInvitationRecipient,
      eq(LinkInvitationRecipient.campaignId, recipient.campaignId),
    );

    if (remaining === 0) {
      campaignDeleted = true;
      await tx
        .delete(LinkInvitationCampaign)
        .where(eq(LinkInvitationCampaign.id, recipient.campaignId));
    } else {
      await tx
        .update(LinkInvitationCampaign)
        .set({ recipientCount: remaining, updatedAt: new Date() })
        .where(eq(LinkInvitationCampaign.id, recipient.campaignId));
    }
  });
  if (readStateChanged()) {
    return {
      success: false,
      error: "Cannot delete a recipient while the campaign is sending",
    };
  }
  const parentLinkIdNow = readParentLinkId();
  if (parentLinkIdNow) await clearLinkAuth(parentLinkIdNow);
  if (readCampaignDeleted()) {
    await clearCampaignSchedule(recipient.campaignId, readScheduledRunId());
  }

  auditInvitation({
    organizationId: args.organizationId,
    linkId: recipient.LinkInvitationCampaign.linkId,
    campaignId: recipient.campaignId,
    actorUserId:
      args.actorUserId ??
      recipient.LinkInvitationCampaign.sentByUserId ??
      undefined,
    action: INVITATION_ACT.deleted,
    metadata: {
      scope: "recipient",
      recipientId: recipient.id,
      recipientEmail: recipient.recipientEmail,
      campaignDeleted: readCampaignDeleted(),
    },
  });

  return { success: true };
}
