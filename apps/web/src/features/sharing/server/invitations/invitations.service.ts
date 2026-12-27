import "server-only";

import { and, db, eq, inArray, lt } from "@hvelv/db";
import type {
  InvitationRecipientStatus,
  InviteCampaignStatus,
} from "@hvelv/db/enums";
import { LinkInvitationCampaign } from "@hvelv/db/schema";

import {
  dataroomAllowed,
  linkAllowed,
  type ApiActor,
} from "@/features/auth/server";
import { featureAllowed } from "@/features/billing/server";
import { dispatchCampaignOutcome } from "@/features/sharing/server/invitations/campaigns/dispatchCampaign";
import { createCampaign } from "@/features/sharing/server/invitations/campaigns/orchestrator";
import type {
  InviteMode,
  SendMode,
} from "@/features/sharing/shared/invitations/shared.ts";
import { assertDocumentAccess } from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import { roomVisibleToActor } from "@/lib/api/roomExclusion";
import { andAll, orAll } from "@/lib/db/sqlPredicates";

export interface Invitation {
  campaignId: string;
  linkId: string;
  recipientCount: number;
  outcome: "sent" | "draft" | "scheduled";
  scheduledAt: Date | null;
}

export interface InvitationRecipient {
  id: string;
  recipientEmail: string;
  status: InvitationRecipientStatus;
  sentAt: Date | null;
  lastResentAt: Date | null;
  firstViewedAt: Date | null;
  resendCount: number;
  campaignId: string;
  campaignStatus: InviteCampaignStatus;
}

export type CreateInvitationInput = {
  emails: string[];
  subject?: string | undefined;
  message?: string | null | undefined;
  templateId?: string | null | undefined;
  distributionMode?: InviteMode | undefined;
  sendCopyToSender?: boolean | undefined;
  sendMode?: SendMode | undefined;
  scheduledAt?: Date | null | undefined;
  senderName?: string | undefined;
};

export async function loadLink(actor: ApiActor, linkId: string) {
  if (!linkAllowed(actor, linkId)) return null;
  const link = await db.query.Link.findFirst({
    columns: { id: true, dataRoomId: true, documentId: true },
    where: { id: linkId, organizationId: actor.organizationId },
  });
  if (!link) return null;
  if (!dataroomAllowed(actor, link.dataRoomId)) return null;
  if (link.documentId && !link.dataRoomId) {
    try {
      await assertDocumentAccess(actor.organizationId, link.documentId, {
        userId: actor.userId,
        scope: actor.scope,
      });
    } catch {
      return null;
    }
  }
  if (link.dataRoomId && !(await roomVisibleToActor(link.dataRoomId, actor))) {
    return null;
  }
  return link;
}

export async function createInvitation(
  actor: ApiActor,
  linkId: string,
  input: CreateInvitationInput,
): Promise<Invitation | null> {
  const link = await loadLink(actor, linkId);
  if (!link) return null;

  if (!(await featureAllowed(actor.organizationId, "emailInvites"))) {
    throw new ApiError({
      code: "forbidden",
      message:
        "Email invitations require the Advanced plan. Upgrade to send invitations.",
    });
  }

  const created = await createCampaign({
    organizationId: actor.organizationId,
    linkId,
    sentByUserId: actor.userId,
    senderName: input.senderName?.trim() || "Someone",
    recipientEmails: input.emails,
    subject: input.subject ?? "",
    customMessage: input.message ?? null,
    templateId: input.templateId ?? null,
    distributionMode: input.distributionMode ?? "SINGLE_LINK",
    restrictOnly: undefined,
    sendCopyToSender: input.sendCopyToSender,
    sendMode: input.sendMode ?? "now",
    scheduledAt: input.scheduledAt ?? null,
  });
  if (!created.success) {
    const message = created.error.toLowerCase();
    if (message.includes("invalid email") || message.includes("recipient")) {
      throw new ApiError({
        code: "unprocessable_entity",
        message: created.error,
      });
    }
    throw new ApiError({ code: "bad_request", message: created.error });
  }

  const dispatched = await dispatchCampaignOutcome(created.data);
  if (!dispatched.success) {
    throw new ApiError({ code: "bad_request", message: dispatched.error });
  }

  return {
    campaignId: created.data.campaignId,
    linkId,
    recipientCount: dispatched.data.recipientCount,
    outcome: dispatched.data.outcome,
    scheduledAt: dispatched.data.scheduledAt
      ? new Date(dispatched.data.scheduledAt)
      : null,
  };
}

export interface InviteRecipientPage {
  recipients: InvitationRecipient[];
  nextCursor: string | null;
}

export async function listInviteRecipients(
  actor: ApiActor,
  linkId: string,
  options?: {
    limit?: number | undefined;
    cursor?: { createdAt: Date; id: string } | undefined;
  },
): Promise<InviteRecipientPage | null> {
  const link = await loadLink(actor, linkId);
  if (!link) return null;
  const limit = Math.min(Math.max(options?.limit ?? 200, 1), 500);

  const campaigns = await db
    .select({
      id: LinkInvitationCampaign.id,
      status: LinkInvitationCampaign.status,
    })
    .from(LinkInvitationCampaign)
    .where(
      and(
        eq(LinkInvitationCampaign.linkId, linkId),
        eq(LinkInvitationCampaign.organizationId, actor.organizationId),
      ),
    );

  const statusByCampaignId = new Map(
    campaigns.map((campaign) => [campaign.id, campaign.status]),
  );
  if (statusByCampaignId.size === 0)
    return { recipients: [], nextCursor: null };

  const cursor = options?.cursor;
  const rows = await db.query.LinkInvitationRecipient.findMany({
    columns: {
      id: true,
      recipientEmail: true,
      status: true,
      sentAt: true,
      lastResentAt: true,
      firstViewedAt: true,
      resendCount: true,
      campaignId: true,
      createdAt: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.campaignId, [...statusByCampaignId.keys()]),
          ...(cursor
            ? [
                orAll(
                  lt(t.createdAt, cursor.createdAt),
                  andAll(
                    eq(t.createdAt, cursor.createdAt),
                    lt(t.id, cursor.id),
                  ),
                ),
              ]
            : []),
        ),
    },
    orderBy: { createdAt: "desc", id: "desc" },
    limit: limit + 1,
  });
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];
  const nextCursor =
    hasMore && last ? `${last.createdAt.toISOString()}|${last.id}` : null;
  const recipients: InvitationRecipient[] = [];
  for (const row of page) {
    const campaignStatus = statusByCampaignId.get(row.campaignId);
    if (!campaignStatus) {
      // Unreachable while rows are filtered by the same map's keys and the
      // campaign FK cascades; skip rather than throw if that ever changes.
      console.warn("[invitations] recipient without campaign status skipped", {
        recipientId: row.id,
        campaignId: row.campaignId,
      });
      continue;
    }
    recipients.push({
      id: row.id,
      recipientEmail: row.recipientEmail,
      status: row.status,
      sentAt: row.sentAt,
      lastResentAt: row.lastResentAt,
      firstViewedAt: row.firstViewedAt,
      resendCount: row.resendCount,
      campaignId: row.campaignId,
      campaignStatus,
    });
  }
  return { recipients, nextCursor };
}
