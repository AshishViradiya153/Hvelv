import "server-only";

import { db, eq } from "@hvelv/db";
import { LinkInvitationCampaign } from "@hvelv/db/schema";

import { logInviteAudit } from "@/features/sharing/server/invitations/audit";
import type { CampaignTimingStatus } from "@/features/sharing/shared/invitations/shared.ts";

import { launchCampaign } from "./launchCampaign";
import {
  clearCampaignSchedule,
  scheduleCampaignSend,
} from "./scheduleCampaign";

export type CampaignSendOutcome = "sent" | "draft" | "scheduled";

export async function dispatchCampaignOutcome(result: {
  campaignId: string;
  recipientCount: number;
  status: CampaignTimingStatus;
  scheduledAt: Date | null;
}): Promise<
  | {
      success: true;
      data: {
        recipientCount: number;
        outcome: CampaignSendOutcome;
        scheduledAt: string | null;
      };
    }
  | { success: false; error: string }
> {
  const {
    campaignId,
    recipientCount,
    status,
    scheduledAt: campaignScheduledAt,
  } = result;

  if (status === "DRAFT") {
    try {
      await clearCampaignSchedule(campaignId);
    } catch {
      // Draft save should succeed even if Trigger cancel fails.
    }
    return {
      success: true,
      data: {
        recipientCount,
        outcome: "draft",
        scheduledAt: null,
      },
    };
  }

  if (status === "SCHEDULED" && campaignScheduledAt) {
    try {
      await scheduleCampaignSend(campaignId, campaignScheduledAt);
    } catch {
      await db
        .update(LinkInvitationCampaign)
        .set({
          status: "DRAFT",
          scheduledAt: null,
          triggerRunId: null,
          updatedAt: new Date(),
        })
        .where(eq(LinkInvitationCampaign.id, campaignId));
      logInviteAudit({
        action: "campaign_schedule_failed",
        campaignId,
        detail: campaignScheduledAt.toISOString(),
      });
      return { success: false, error: "Failed to schedule send" };
    }

    logInviteAudit({ action: "campaign_scheduled", campaignId });

    return {
      success: true,
      data: {
        recipientCount,
        outcome: "scheduled",
        scheduledAt: campaignScheduledAt.toISOString(),
      },
    };
  }

  const launch = await launchCampaign(campaignId);
  if (!launch.success) {
    return { success: false, error: launch.error ?? "Send failed" };
  }

  return {
    success: true,
    data: {
      recipientCount,
      outcome: "sent",
      scheduledAt: null,
    },
  };
}
