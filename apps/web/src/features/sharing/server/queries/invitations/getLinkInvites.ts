import { defined } from "@/lib/defined";

import "server-only";

import { count, db, eq, inArray, sql } from "@hvelv/db";
import {
  LinkInvitationCampaign,
  LinkInvitationRecipient,
  Viewer,
} from "@hvelv/db/schema";

import type { CampaignHistoryCursor } from "@/features/sharing/shared/invitations/campaignHistoryCursor";
import {
  CAMPAIGN_PREFILL_STATUSES,
  HISTORY_STATUSES,
  INACTIVE_STATUSES,
  isStaleSending,
  PENDING_STATUSES,
} from "@/features/sharing/shared/invitations/shared.ts";
import { andAll } from "@/lib/db/sqlPredicates";

const campaignListColumns = {
  id: true,
  status: true,
  recipientCount: true,
  scheduledAt: true,
  sentAt: true,
  createdAt: true,
  updatedAt: true,
} as const;
const HISTORY_PAGE_SIZE = 25;
const HISTORY_MAX_PAGE_SIZE = 100;

async function getPendingCampaigns(linkId: string, organizationId: string) {
  // No cap: every DRAFT/SCHEDULED campaign stays visible and actionable.
  return db.query.LinkInvitationCampaign.findMany({
    columns: campaignListColumns,
    where: {
      linkId,
      organizationId,
      status: { in: [...PENDING_STATUSES] },
    },
    orderBy: { createdAt: "desc", id: "desc" },
  });
}
async function getHistoryCampaigns(
  linkId: string,
  organizationId: string,
  page?: {
    cursor?: CampaignHistoryCursor | undefined;
    limit?: number | undefined;
  },
) {
  const limit = Math.min(
    Math.max(page?.limit ?? HISTORY_PAGE_SIZE, 1),
    HISTORY_MAX_PAGE_SIZE,
  );
  const cursor = page?.cursor;
  const rows = await db.query.LinkInvitationCampaign.findMany({
    columns: campaignListColumns,
    where: {
      RAW: (t) =>
        andAll(
          eq(t.linkId, linkId),
          eq(t.organizationId, organizationId),
          inArray(t.status, [...HISTORY_STATUSES]),
          ...(cursor
            ? [
                sql`(${t.createdAt}, ${t.id}) < (${cursor.createdAt}, ${cursor.id})`,
              ]
            : []),
        ),
    },
    orderBy: { createdAt: "desc", id: "desc" },
    // One extra row detects whether another page exists.
    limit: limit + 1,
  });
  const hasMore = rows.length > limit;
  const campaigns = hasMore ? rows.slice(0, limit) : rows;
  const partialFailureIds: string[] = [];
  for (const campaign of campaigns) {
    if (
      campaign.status === "PARTIAL_FAILURE" ||
      isStaleSending(campaign.status, campaign.updatedAt)
    ) {
      partialFailureIds.push(campaign.id);
    }
  }
  const pendingByCampaign = new Map<string, number>();
  if (partialFailureIds.length > 0) {
    const pendingGroups = await db
      .select({
        campaignId: LinkInvitationRecipient.campaignId,
        count: count(),
      })
      .from(LinkInvitationRecipient)
      .where(
        andAll(
          inArray(LinkInvitationRecipient.campaignId, partialFailureIds),
          eq(LinkInvitationRecipient.status, "PENDING"),
        ),
      )
      .groupBy(LinkInvitationRecipient.campaignId);
    for (const group of pendingGroups) {
      pendingByCampaign.set(group.campaignId, group.count);
    }
  }
  const lastCampaign = campaigns[campaigns.length - 1];
  return {
    campaigns: campaigns.map((campaign) => ({
      ...campaign,
      pendingRecipientCount:
        campaign.status === "PARTIAL_FAILURE" ||
        isStaleSending(campaign.status, campaign.updatedAt)
          ? (pendingByCampaign.get(campaign.id) ?? 0)
          : 0,
    })),
    nextCursor:
      hasMore && lastCampaign
        ? { createdAt: lastCampaign.createdAt, id: lastCampaign.id }
        : null,
  };
}
export async function getCampaigns(
  linkId: string,
  organizationId: string,
  historyPage?: {
    cursor?: CampaignHistoryCursor | undefined;
    limit?: number | undefined;
  },
) {
  const [pending, history] = await Promise.all([
    // Pending is only rendered from the first page; later pages skip it.
    historyPage?.cursor
      ? Promise.resolve([])
      : getPendingCampaigns(linkId, organizationId),
    getHistoryCampaigns(linkId, organizationId, historyPage),
  ]);
  return {
    pending,
    history: history.campaigns,
    historyNextCursor: history.nextCursor,
  };
}
export async function getCampaignForEdit(
  campaignId: string,
  organizationId: string,
  linkId: string,
) {
  const campaign = await db.query.LinkInvitationCampaign.findFirst({
    columns: {
      id: true,
      subject: true,
      customMessage: true,
      templateId: true,
      distributionMode: true,
      sendCopyToSender: true,
      status: true,
      scheduledAt: true,
    },
    where: {
      id: campaignId,
      organizationId,
      linkId,
      status: { in: [...CAMPAIGN_PREFILL_STATUSES] },
    },
    with: {
      LinkInvitationRecipients: {
        columns: { recipientEmail: true },
        orderBy: { createdAt: "asc", id: "asc" },
      },
    },
  });
  if (!campaign) return null;
  return {
    id: campaign.id,
    subject: campaign.subject,
    customMessage: campaign.customMessage,
    templateId: campaign.templateId,
    distributionMode: campaign.distributionMode,
    sendCopyToSender: campaign.sendCopyToSender,
    status: campaign.status,
    scheduledAt: campaign.scheduledAt?.toISOString() ?? null,
    recipientEmails: campaign.LinkInvitationRecipients.map(
      (recipient) => recipient.recipientEmail,
    ),
  };
}
export async function getViewerTimeline(
  viewerId: string,
  organizationId: string,
  caller?: {
    userId: string;
    scope?: "ALL" | "SHARED" | undefined;
  },
) {
  const restrictToVisibleRooms = caller !== undefined && caller.scope !== "ALL";
  return db.query.LinkInvitationRecipient.findMany({
    columns: {
      id: true,
      status: true,
      sentAt: true,
      lastResentAt: true,
      firstViewedAt: true,
      resendCount: true,
    },
    where: {
      RAW: (
        recipient,
        { and: andFn, eq: eqFn, notInArray: notInFn, exists: existsFn },
      ) =>
        defined(
          andFn(
            eqFn(recipient.viewerId, viewerId),
            restrictToVisibleRooms
              ? sql`not exists (
                    select 1
                    from "LinkInvitationCampaign" c
                    inner join "Link" l on l."id" = c."linkId"
                    inner join "dataRoomExcludedMember" e
                      on e."dataRoomId" = l."dataRoomId"
                    where c."id" = ${recipient.campaignId}
                      and e."userId" = ${caller.userId}
                  )`
              : undefined,
            existsFn(
              db
                .select({ one: sql`1` })
                .from(Viewer)
                .where(
                  andFn(
                    eqFn(Viewer.id, recipient.viewerId),
                    eqFn(Viewer.organizationId, organizationId),
                  ),
                ),
            ),
            existsFn(
              db
                .select({ one: sql`1` })
                .from(LinkInvitationCampaign)
                .where(
                  andFn(
                    eqFn(LinkInvitationCampaign.id, recipient.campaignId),
                    eqFn(LinkInvitationCampaign.organizationId, organizationId),
                    notInFn(LinkInvitationCampaign.status, [
                      ...INACTIVE_STATUSES,
                    ]),
                  ),
                ),
            ),
          ),
        ),
    },
    with: {
      LinkInvitationCampaign: {
        columns: {
          status: true,
          subject: true,
          linkTypeContext: true,
        },
        with: {
          Link: {
            columns: {
              id: true,
              name: true,
            },
            with: {
              document_documentId: {
                columns: { name: true },
              },
              dataRoom: {
                columns: { name: true },
              },
            },
          },
        },
      },
    },
    orderBy: { createdAt: "desc", id: "desc" },
  }).then((rows) =>
    rows.map((row) => ({
      id: row.id,
      status: row.status,
      sentAt: row.sentAt,
      lastResentAt: row.lastResentAt,
      firstViewedAt: row.firstViewedAt,
      resendCount: row.resendCount,
      campaign: {
        status: row.LinkInvitationCampaign.status,
        subject: row.LinkInvitationCampaign.subject,
        linkTypeContext: row.LinkInvitationCampaign.linkTypeContext,
        link: {
          id: row.LinkInvitationCampaign.Link.id,
          name: row.LinkInvitationCampaign.Link.name,
          document: row.LinkInvitationCampaign.Link.document_documentId,
          dataRoom: row.LinkInvitationCampaign.Link.dataRoom,
        },
      },
    })),
  );
}
