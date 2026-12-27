import { featureAllowed } from "@/features/billing/server/assertPlanLimit";
import {
  deliverAll,
  maybeSenderCopy,
} from "@/features/sharing/server/invitations/email/deliverEmail";
import {
  auditInvitation,
  INVITATION_ACT,
} from "@/lib/audit/dataroomInvitationAudit";

import "server-only";

import { logger, task } from "@trigger.dev/sdk/v3";

import { and, db, eq } from "@hvelv/db";
import { LinkInvitationCampaign } from "@hvelv/db/schema";

const TASK_MAX_DURATION_SEC = 15 * 60;

const RUNNABLE_STATUSES = ["SCHEDULED", "SENDING", "PARTIAL_FAILURE"] as const;
const CLAIMABLE_STATUSES = ["SCHEDULED", "PARTIAL_FAILURE"] as const;

export type InviteBatchPayload = {
  campaignId: string;
  deliverSenderCopy?: boolean | undefined;
  nonce?: string | undefined;
};

export const linkInviteBatch = task({
  id: "link-invite-batch",
  maxDuration: TASK_MAX_DURATION_SEC,
  retry: { maxAttempts: 2 },
  run: async (payload: InviteBatchPayload) => {
    const { campaignId } = payload;

    const campaign = await db.query.LinkInvitationCampaign.findFirst({
      columns: {
        id: true,
        organizationId: true,
        linkId: true,
        sentByUserId: true,
        status: true,
        sendCopyToSender: true,
        triggerRunId: true,
      },
      where: { id: campaignId },
      with: {
        User: {
          columns: { email: true },
        },
      },
    });

    if (!campaign) {
      logger.warn("Campaign not found", { campaignId });
      return { skipped: true, reason: "not_found" };
    }

    if (
      campaign.status === "SENDING" &&
      (payload.nonce == null || campaign.triggerRunId !== payload.nonce)
    ) {
      // Owned by a sync launch or a newer async run — never double-send.
      // Checked before the plan gate so a stale duplicate cannot cancel
      // the owning run's in-flight campaign.
      return { skipped: true, reason: "superseded" };
    }

    // The task can run after a downgrade (queued by launchCampaign or a
    // retry). Cancel instead of sending on a plan that no longer includes it.
    if (!(await featureAllowed(campaign.organizationId, "emailInvites"))) {
      await db
        .update(LinkInvitationCampaign)
        .set({
          status: "CANCELLED",
          triggerRunId: null,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(LinkInvitationCampaign.id, campaignId),
            // Snapshot fence: only cancel the state we actually observed,
            // never a newer run's claim taken after our snapshot.
            eq(LinkInvitationCampaign.status, campaign.status),
          ),
        );
      return { skipped: true, reason: "plan_gate" };
    }

    if (!(RUNNABLE_STATUSES as readonly string[]).includes(campaign.status)) {
      return { skipped: true, reason: campaign.status.toLowerCase() };
    }

    if ((CLAIMABLE_STATUSES as readonly string[]).includes(campaign.status)) {
      const claimed = await db
        .update(LinkInvitationCampaign)
        .set({
          status: "SENDING",
          scheduledAt: null,
          // Keep this run's nonce: deliverAll's final write is nonce-bound,
          // and nulling it here would strand a retry attempt in SENDING.
          triggerRunId: payload.nonce ?? null,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(LinkInvitationCampaign.id, campaignId),
            eq(LinkInvitationCampaign.status, campaign.status),
          ),
        )
        .returning({ id: LinkInvitationCampaign.id });

      if (claimed.length === 0) {
        return { skipped: true, reason: "already_claimed" };
      }
    }

    try {
      const result = await deliverAll(campaignId, payload.nonce);

      if (payload.deliverSenderCopy !== false) {
        await maybeSenderCopy({
          campaignId,
          sendCopyToSender: campaign.sendCopyToSender,
          senderEmail: campaign.User?.email ?? undefined,
        });
      }

      auditInvitation({
        organizationId: campaign.organizationId,
        linkId: campaign.linkId,
        campaignId,
        actorUserId: campaign.sentByUserId ?? undefined,
        action: INVITATION_ACT.sent,
        metadata: { bulk: true },
      });

      logger.info("Invitation batch complete", { campaignId, ...result });

      const { emit, notifyCampaignDone } =
        await import("@/features/notifications/server/emitters");
      await emit("campaign:done", () => notifyCampaignDone(campaignId));

      return result;
    } catch (error) {
      // Async failures must flip the campaign out of SENDING, otherwise it
      // stays stuck with no retry/cancel path. Never overwrite CANCELLED,
      // and never a newer run's claim (nonce-bound).
      await db
        .update(LinkInvitationCampaign)
        .set({
          status: "PARTIAL_FAILURE",
          triggerRunId: null,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(LinkInvitationCampaign.id, campaignId),
            // Only our own in-flight claim may be flipped: SENDING cannot
            // be re-claimed by a newer run, and the nonce fence applies
            // whenever this run carries one.
            eq(LinkInvitationCampaign.status, "SENDING"),
            ...(payload.nonce
              ? [eq(LinkInvitationCampaign.triggerRunId, payload.nonce)]
              : []),
          ),
        );
      auditInvitation({
        organizationId: campaign.organizationId,
        linkId: campaign.linkId,
        campaignId,
        actorUserId: campaign.sentByUserId ?? undefined,
        action: INVITATION_ACT.sendFailed,
        metadata: { bulk: true },
      });
      logger.error("Invitation batch failed", { campaignId, error });
      throw error;
    }
  },
});
