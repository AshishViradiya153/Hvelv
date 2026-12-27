import {
  auditInvitation,
  INVITATION_ACT,
} from "@/lib/audit/dataroomInvitationAudit";

import "server-only";

import { randomUUID } from "node:crypto";
import { tasks } from "@trigger.dev/sdk/v3";
import { waitUntil } from "@vercel/functions";

import { and, db, eq, inArray, ne } from "@hvelv/db";
import {
  LinkInvitationCampaign,
  LinkInvitationRecipient,
} from "@hvelv/db/schema";

import { featureAllowed } from "@/features/billing/server";
import { revokeCampaignAccess } from "@/features/sharing/server/invitations/access/revokeAccess";
import { logInviteAudit } from "@/features/sharing/server/invitations/audit";
import {
  deliverAll,
  maybeSenderCopy,
} from "@/features/sharing/server/invitations/email/deliverEmail";
import {
  isBulkSend,
  isStaleSending,
  LAUNCH_STATUSES,
  RETRY_STATUSES,
} from "@/features/sharing/shared/invitations/shared.ts";
import type { linkInviteBatch } from "@/lib/trigger/linkInviteBatch.task";

import { clearCampaignSchedule } from "./scheduleCampaign";

async function deliverCampaign(
  campaignId: string,
  recipientCount: number,
  options: {
    deliverSenderCopy: boolean;
    sendCopyToSender: boolean;
    senderEmail: string | null;
  },
  nonce: string = randomUUID(),
): Promise<string> {
  if (isBulkSend(recipientCount)) {
    // Nonce handshake: the stored nonce proves THIS run owns the SENDING claim. Stale delayed tasks (failed
    // cancel, double trigger) carry a different or missing nonce and must skip instead of double-sending.
    await db
      .update(LinkInvitationCampaign)
      .set({ triggerRunId: nonce, updatedAt: new Date() })
      .where(eq(LinkInvitationCampaign.id, campaignId));
    await tasks.trigger<typeof linkInviteBatch>("link-invite-batch", {
      campaignId,
      deliverSenderCopy: options.deliverSenderCopy,
      nonce,
    });
    return nonce;
  }

  // Inline runs claim a nonce too, so a zombie run's final write cannot
  // overwrite the owning run's status after a stale-retry takeover.
  await db
    .update(LinkInvitationCampaign)
    .set({ triggerRunId: nonce, updatedAt: new Date() })
    .where(eq(LinkInvitationCampaign.id, campaignId));
  await deliverAll(campaignId, nonce);
  if (options.deliverSenderCopy) {
    await maybeSenderCopy({
      campaignId,
      sendCopyToSender: options.sendCopyToSender,
      senderEmail: options.senderEmail,
    });
  }
  // Inline completion notifies like the async task does (deduped by key).
  // waitUntil keeps the retrying emitter alive after the response.
  const { emit, notifyCampaignDone } =
    await import("@/features/notifications/server");
  waitUntil(emit("campaign:done", () => notifyCampaignDone(campaignId)));
  return nonce;
}

export async function launchCampaign(
  campaignId: string,
): Promise<{ success: boolean; error?: string | undefined }> {
  const campaign = await db.query.LinkInvitationCampaign.findFirst({
    columns: {
      id: true,
      organizationId: true,
      sentByUserId: true,
      linkId: true,
      recipientCount: true,
      sendCopyToSender: true,
    },
    where: { id: campaignId },
    with: {
      User: {
        columns: { email: true },
      },
    },
  });

  if (!campaign) {
    return { success: false, error: "Campaign not found" };
  }

  // Scheduled/retried sends re-check the entitlement: a downgrade between
  // scheduling and launch must not use the paid email pipeline.
  if (!(await featureAllowed(campaign.organizationId, "emailInvites"))) {
    // Guard on pre-launch states only: a concurrent launch may already
    // have claimed SENDING, and cancelling it would strand a partial send.
    // Revoke prepared access in the same tx as the cancel, like the user path.
    await db.transaction(async (tx) => {
      const canceled = await tx
        .update(LinkInvitationCampaign)
        .set({
          status: "CANCELLED",
          scheduledAt: null,
          triggerRunId: null,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(LinkInvitationCampaign.id, campaignId),
            inArray(LinkInvitationCampaign.status, ["DRAFT", "SCHEDULED"]),
          ),
        )
        .returning({ id: LinkInvitationCampaign.id });
      if (canceled.length > 0) {
        await revokeCampaignAccess(tx, campaignId);
      }
    });
    return {
      success: false,
      error: "Email invitations require the Advanced plan",
    };
  }

  await clearCampaignSchedule(campaignId);

  const claimed = await db
    .update(LinkInvitationCampaign)
    .set({
      status: "SENDING",
      scheduledAt: null,
      triggerRunId: null,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(LinkInvitationCampaign.id, campaignId),
        inArray(LinkInvitationCampaign.status, [...LAUNCH_STATUSES]),
      ),
    )
    .returning({ id: LinkInvitationCampaign.id });

  if (claimed.length === 0) {
    return { success: false, error: "Campaign cannot be sent" };
  }

  const runNonce = randomUUID();
  try {
    await deliverCampaign(
      campaignId,
      campaign.recipientCount,
      {
        deliverSenderCopy: true,
        sendCopyToSender: campaign.sendCopyToSender,
        senderEmail: campaign.User?.email ?? null,
      },
      runNonce,
    );
  } catch {
    await db
      .update(LinkInvitationCampaign)
      .set({ status: "PARTIAL_FAILURE", updatedAt: new Date() })
      .where(
        and(
          eq(LinkInvitationCampaign.id, campaignId),
          ne(LinkInvitationCampaign.status, "CANCELLED"),
          eq(LinkInvitationCampaign.triggerRunId, runNonce),
        ),
      );
    logInviteAudit({ action: "campaign_send_failed", campaignId });
    auditInvitation({
      organizationId: campaign.organizationId,
      linkId: campaign.linkId,
      campaignId,
      actorUserId: campaign.sentByUserId ?? undefined,
      action: INVITATION_ACT.sendFailed,
    });
    return { success: false, error: "Send failed" };
  }

  if (isBulkSend(campaign.recipientCount)) {
    logInviteAudit({
      action: "campaign_sent",
      campaignId,
      detail: "async bulk dispatch, status=SENDING",
    });
  } else {
    logInviteAudit({ action: "campaign_sent", campaignId });
  }

  // Bulk sends complete asynchronously in link-invite-batch, which emits
  // the SENT/FAILED rows at its terminal points instead of here.
  if (!isBulkSend(campaign.recipientCount)) {
    auditInvitation({
      organizationId: campaign.organizationId,
      linkId: campaign.linkId,
      campaignId,
      actorUserId: campaign.sentByUserId ?? undefined,
      action: INVITATION_ACT.sent,
    });
  }
  return { success: true };
}

export async function retryCampaign(campaignId: string): Promise<{
  success: boolean;
  error?: string | undefined;
  count?: number | undefined;
}> {
  const campaign = await db.query.LinkInvitationCampaign.findFirst({
    columns: { id: true, status: true, updatedAt: true },
    where: { id: campaignId },
  });

  if (!campaign) {
    return { success: false, error: "Campaign not found" };
  }

  if (isStaleSending(campaign.status, campaign.updatedAt)) {
    // CAS on the exact row we read: a cancel/completion landing in between
    // must not be flipped back to PARTIAL_FAILURE and relaunched.
    const flipped = await db
      .update(LinkInvitationCampaign)
      .set({ status: "PARTIAL_FAILURE", updatedAt: new Date() })
      .where(
        and(
          eq(LinkInvitationCampaign.id, campaignId),
          eq(LinkInvitationCampaign.status, "SENDING"),
          eq(LinkInvitationCampaign.updatedAt, campaign.updatedAt),
        ),
      )
      .returning({ id: LinkInvitationCampaign.id });
    if (flipped.length === 0) {
      return { success: false, error: "Campaign cannot be retried" };
    }
    campaign.status = "PARTIAL_FAILURE";
  }

  const pendingCount = await db.$count(
    LinkInvitationRecipient,
    and(
      eq(LinkInvitationRecipient.campaignId, campaignId),
      eq(LinkInvitationRecipient.status, "PENDING"),
    ),
  );

  if (pendingCount === 0) {
    return { success: false, error: "No failed deliveries to retry" };
  }

  const claimed = await db
    .update(LinkInvitationCampaign)
    .set({ status: "SENDING", updatedAt: new Date() })
    .where(
      and(
        eq(LinkInvitationCampaign.id, campaignId),
        inArray(LinkInvitationCampaign.status, [...RETRY_STATUSES]),
      ),
    )
    .returning({ id: LinkInvitationCampaign.id });

  if (claimed.length === 0) {
    return { success: false, error: "Campaign cannot be retried" };
  }

  const runNonce = randomUUID();
  try {
    await deliverCampaign(
      campaignId,
      pendingCount,
      {
        deliverSenderCopy: false,
        sendCopyToSender: false,
        senderEmail: null,
      },
      runNonce,
    );
  } catch {
    await db
      .update(LinkInvitationCampaign)
      .set({ status: "PARTIAL_FAILURE", updatedAt: new Date() })
      .where(
        and(
          eq(LinkInvitationCampaign.id, campaignId),
          ne(LinkInvitationCampaign.status, "CANCELLED"),
          eq(LinkInvitationCampaign.triggerRunId, runNonce),
        ),
      );
    return { success: false, error: "Retry failed" };
  }

  return { success: true, count: pendingCount };
}
