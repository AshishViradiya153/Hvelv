import "server-only";

import { randomUUID } from "node:crypto";
import { runs, tasks } from "@trigger.dev/sdk/v3";

import { and, db, eq } from "@hvelv/db";
import { LinkInvitationCampaign } from "@hvelv/db/schema";

import {
  assertScheduleWindow,
  SCHEDULED_RUN_TTL,
} from "@/features/sharing/shared/invitations/shared.ts";
import type { linkInviteBatch } from "@/lib/trigger/linkInviteBatch.task";

/** Vary the key with target time: a reused key returns the cancelled run's handle, so reschedules never send. */
function scheduleIdempotencyKey(campaignId: string, scheduledAt: Date) {
  return `invite-schedule-${campaignId}-${scheduledAt.toISOString()}`;
}

async function cancelScheduledRun(
  triggerRunId: string | null | undefined,
): Promise<void> {
  if (!triggerRunId) return;
  try {
    await runs.cancel(triggerRunId);
  } catch (error) {
    console.warn("Failed to cancel Trigger run", triggerRunId, error);
  }
}

export async function clearCampaignSchedule(
  campaignId: string,
  knownTriggerRunId?: string | null | undefined,
): Promise<void> {
  // Callers that already nulled/deleted the row pass the captured run id:
  // re-reading the row then would find nothing to cancel and orphan the
  // delayed run (which would win the claim CAS at fire time).
  let triggerRunId = knownTriggerRunId;
  if (triggerRunId === undefined) {
    const campaign = await db.query.LinkInvitationCampaign.findFirst({
      columns: { triggerRunId: true },
      where: { id: campaignId },
    });
    if (!campaign) return;
    triggerRunId = campaign.triggerRunId;
  }

  await cancelScheduledRun(triggerRunId);
  if (triggerRunId) {
    // Fence on the canceled run: a newer launch may have claimed the row.
    await db
      .update(LinkInvitationCampaign)
      .set({ triggerRunId: null, updatedAt: new Date() })
      .where(
        and(
          eq(LinkInvitationCampaign.id, campaignId),
          eq(LinkInvitationCampaign.triggerRunId, triggerRunId),
        ),
      );
  }
}

export async function scheduleCampaignSend(
  campaignId: string,
  scheduledAt: Date,
): Promise<void> {
  assertScheduleWindow(scheduledAt);

  const delay = scheduledAt.toISOString();
  const campaign = await db.query.LinkInvitationCampaign.findFirst({
    columns: { triggerRunId: true },
    where: { id: campaignId },
  });

  if (campaign?.triggerRunId) {
    try {
      await runs.reschedule(campaign.triggerRunId, { delay });
      return;
    } catch (error) {
      console.warn(
        "Failed to reschedule Trigger run; re-queueing",
        campaign.triggerRunId,
        error,
      );
      await cancelScheduledRun(campaign.triggerRunId);
    }
  }

  // Nonce handshake (launchCampaign parity): a retry of this run re-claims
  // SENDING instead of being superseded-skip stranded after a timeout kill.
  const handle = await tasks.trigger<typeof linkInviteBatch>(
    "link-invite-batch",
    { campaignId, deliverSenderCopy: true, nonce: randomUUID() },
    {
      delay,
      idempotencyKey: scheduleIdempotencyKey(campaignId, scheduledAt),
      ttl: SCHEDULED_RUN_TTL,
    },
  );

  await db
    .update(LinkInvitationCampaign)
    .set({ triggerRunId: handle.id, updatedAt: new Date() })
    .where(eq(LinkInvitationCampaign.id, campaignId));
}
