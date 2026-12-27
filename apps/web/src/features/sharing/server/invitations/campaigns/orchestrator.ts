import {
  auditInvitation,
  INVITATION_ACT,
} from "@/lib/audit/dataroomInvitationAudit";
import { defined } from "@/lib/defined";

import "server-only";

import { db, eq, inArray, notInArray, type TxClient } from "@hvelv/db";
import { LinkInvitationCampaign } from "@hvelv/db/schema";

import { mapParentLinkForClone } from "@/features/sharing/server/invitations/access/childLink";
import {
  lockParentIfNeeded,
  lockParentLink,
  stripDeniedInvitees,
} from "@/features/sharing/server/invitations/access/restrictLinkAccess";
import { logInviteAudit } from "@/features/sharing/server/invitations/audit";
import { createRecipients } from "@/features/sharing/server/invitations/recipients/recipientRecords";
import { resolveContent } from "@/features/sharing/server/invitations/templates/resolveTemplate";
import {
  resolveLinkBaseUrl,
  type LinkUrlParts,
} from "@/features/sharing/server/invitations/tokens/resolveUrl";
import { buildSecurityMeta } from "@/features/sharing/server/invitations/tokens/securityMeta";
import {
  validateEmails,
  validateParentLink,
} from "@/features/sharing/server/invitations/validators";
import {
  resolveCampaignTiming,
  ScheduleWindowError,
  toInviteContext,
  type InviteMode,
  type ScheduleErrorCode,
  type SendMode,
} from "@/features/sharing/shared/invitations/shared.ts";
import { clearLinkAuth } from "@/features/viewer/server";
import { andAll } from "@/lib/db/sqlPredicates";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";
import {
  buildObjectDispatchBatch,
  type ObjectDispatchSubject,
} from "@/lib/webhooks/objectDispatch";

export interface CreateInput {
  organizationId: string;
  linkId: string;
  sentByUserId: string;
  senderName: string;
  recipientEmails: string[];
  subject: string;
  customMessage?: string | null | undefined;
  templateId?: string | null | undefined;
  distributionMode: InviteMode;
  restrictOnly?: boolean | undefined;
  sendCopyToSender?: boolean | undefined;
  sendMode?: SendMode | undefined;
  scheduledAt?: Date | null | undefined;
}
export interface CreatedCampaign {
  campaignId: string;
  recipientCount: number;
  status: "SENDING" | "DRAFT" | "SCHEDULED";
  scheduledAt: Date | null;
}
export const parentLinkInviteWith = {
  LinkTags: { columns: { tagId: true } },
  CustomFields: { orderBy: { orderIndex: "asc" } },
  Domain: { columns: { slug: true } },
  document_documentId: { columns: { name: true } },
  dataRoom: { columns: { name: true } },
  Organization: { columns: { name: true } },
} as const;
export async function createCampaign(input: CreateInput): Promise<
  | {
      success: true;
      data: CreatedCampaign;
    }
  | {
      success: false;
      error: string;
      code?: ScheduleErrorCode | undefined;
    }
> {
  const parentLinkRow = await db.query.Link.findFirst({
    where: {
      id: input.linkId,
      organizationId: input.organizationId,
    },
    with: parentLinkInviteWith,
  });
  const parentLink = parentLinkRow
    ? {
        ...mapParentLinkForClone(parentLinkRow),
        document: parentLinkRow.document_documentId,
        dataRoom: parentLinkRow.dataRoom,
        organization: parentLinkRow.Organization,
      }
    : null;
  const validation = validateParentLink(parentLink);
  if (!validation.ok) {
    return {
      success: false,
      error: validation.message,
    };
  }
  const { valid: recipients, invalid } = validateEmails(input.recipientEmails);
  if (invalid.length > 0) {
    return {
      success: false,
      error: `Invalid email address: ${invalid[0]}`,
    };
  }
  if (recipients.length === 0) {
    return {
      success: false,
      error: "At least one recipient is required",
    };
  }
  const linkTypeContext = toInviteContext(defined(parentLink).linkType);
  const contentName =
    defined(parentLink).dataRoom?.name ??
    defined(parentLink).document?.name ??
    defined(parentLink).name ??
    "Shared content";
  const resolved = await resolveContent({
    organizationId: input.organizationId,
    linkTypeContext,
    subject: input.subject.trim() || null,
    customMessage: input.customMessage,
    templateId: input.templateId,
    variables: {
      organizationName: defined(parentLink).organization?.name ?? "Hvelv",
      senderName: input.senderName,
      contentName,
    },
  });
  let timing: ReturnType<typeof resolveCampaignTiming>;
  try {
    timing = resolveCampaignTiming(input.sendMode, input.scheduledAt);
  } catch (error) {
    return {
      success: false,
      error: "Invalid schedule",
      ...(error instanceof ScheduleWindowError ? { code: error.code } : {}),
    };
  }
  const effectiveRestrictOnly =
    linkTypeContext === "DOCUMENT" ? input.restrictOnly : true;
  let lockedParent = false;
  const readLockedParent = (): boolean => lockedParent;
  try {
    const result = await db.transaction(async (tx) => {
      // Serialize invite creation per parent link before the dedupe check.
      await lockParentLink(tx, input.linkId);
      const conflicts = await findActiveInvitesTx(tx, {
        linkId: input.linkId,
        emails: recipients,
      });
      if (conflicts.length > 0) {
        throw new ConflictError(
          `Already invited: ${conflicts.slice(0, 3).join(", ")}${conflicts.length > 3 ? ` (+${conflicts.length - 3} more)` : ""}. Revoke or resend the existing invite instead.`,
        );
      }
      // Union sibling campaigns' emails (updateCampaign parity).
      const siblingEmails = await findSiblingActiveEmails(tx, {
        linkId: input.linkId,
        excludeCampaignId: "",
      });
      lockedParent = await lockParentIfNeeded(tx, {
        linkId: input.linkId,
        emails: [...new Set([...recipients, ...siblingEmails])],
        mode: input.distributionMode,
        restrictOnly: effectiveRestrictOnly,
      });
      // A re-invite after revoke must not inherit the revoke's deny entry.
      await stripDeniedInvitees(tx, input.linkId, recipients);
      // Rows are never born SENDING: launchCampaign owns the DRAFT → SENDING claim, so concurrent
      // launches cannot both win. timing.status still drives dispatch routing in-memory.
      const storedStatus =
        timing.status === "SENDING" ? "DRAFT" : timing.status;
      const [created] = await tx
        .insert(LinkInvitationCampaign)
        .values({
          organizationId: input.organizationId,
          linkId: input.linkId,
          sentByUserId: input.sentByUserId,
          templateId: resolved.templateId,
          subject: resolved.subject,
          customMessage: resolved.body || null,
          distributionMode: input.distributionMode,
          linkTypeContext,
          status: storedStatus,
          scheduledAt: storedStatus === "DRAFT" ? null : timing.scheduledAt,
          sendCopyToSender: input.sendCopyToSender ?? false,
          recipientCount: recipients.length,
          metadata: buildSecurityMeta(defined(parentLink)),
        })
        .returning();
      if (!created) {
        throw new Error("Failed to create campaign");
      }
      const viewerSubjects: ObjectDispatchSubject[] = await createRecipients(
        tx,
        {
          campaignId: created.id,
          organizationId: input.organizationId,
          emails: recipients,
        },
      );
      const dispatches: Dispatch[] = await buildObjectDispatchBatch({
        tx,
        organizationId: input.organizationId,
        object: "viewer",
        action: "created",
        subjects: viewerSubjects,
      });
      return { campaign: created, dispatches };
    });
    const { campaign, dispatches } = result;
    // After commit: a rolled-back tx never reaches this line, and a nested
    // enqueue would be dropped with the scope.
    enqueueWebhooks(input.organizationId, dispatches);
    const lockedParentNow = readLockedParent();
    if (lockedParentNow) {
      await clearLinkAuth(input.linkId);
    }
    auditInvitation({
      organizationId: input.organizationId,
      linkId: input.linkId,
      campaignId: campaign.id,
      actorUserId: input.sentByUserId,
      action: INVITATION_ACT.created,
      metadata: {
        recipientCount: recipients.length,
        distributionMode: input.distributionMode,
      },
    });
    logInviteAudit({
      action: "campaign_created",
      organizationId: input.organizationId,
      campaignId: campaign.id,
      linkId: input.linkId,
      detail: `${recipients.length} recipient(s), mode=${input.distributionMode}, timing=${timing.status}`,
    });
    return {
      success: true,
      data: {
        campaignId: campaign.id,
        recipientCount: recipients.length,
        status: timing.status,
        scheduledAt: timing.scheduledAt,
      },
    };
  } catch (error) {
    if (error instanceof ConflictError) {
      return {
        success: false,
        error: error.message,
      };
    }
    throw error;
  }
}
class ConflictError extends Error {}
async function findActiveInvitesOn(
  store: TxClient,
  args: {
    linkId: string;
    emails: string[];
    excludeCampaignId?: string | undefined;
  },
): Promise<string[]> {
  if (args.emails.length === 0) {
    return [];
  }
  const normalized = [
    ...new Set(args.emails.map((email) => email.toLowerCase())),
  ];
  const campaignRows = await store
    .select({
      id: LinkInvitationCampaign.id,
    })
    .from(LinkInvitationCampaign)
    .where(
      andAll(
        eq(LinkInvitationCampaign.linkId, args.linkId),
        // CANCELLED campaigns are not active: their recipients can be invited again.
        notInArray(LinkInvitationCampaign.status, ["CANCELLED"]),
      ),
    );
  const campaignIds = campaignRows
    .map((row) => row.id)
    .filter((id) => id !== args.excludeCampaignId);
  if (campaignIds.length === 0) {
    return [];
  }
  const rows = await store.query.LinkInvitationRecipient.findMany({
    columns: {
      recipientEmail: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.campaignId, campaignIds),
          inArray(t.recipientEmail, normalized),
          notInArray(t.status, ["REVOKED", "EXPIRED"]),
        ),
    },
  });
  return [...new Set(rows.map((row) => row.recipientEmail.toLowerCase()))];
}
export async function findActiveInvitesTx(
  tx: TxClient,
  args: {
    linkId: string;
    emails: string[];
    excludeCampaignId?: string | undefined;
  },
): Promise<string[]> {
  return findActiveInvitesOn(tx, args);
}
export async function findSiblingActiveEmails(
  tx: TxClient,
  args: {
    linkId: string;
    excludeCampaignId: string;
  },
): Promise<string[]> {
  const campaignRows = await tx
    .select({
      id: LinkInvitationCampaign.id,
    })
    .from(LinkInvitationCampaign)
    .where(eq(LinkInvitationCampaign.linkId, args.linkId));
  const campaignIds = campaignRows
    .map((row) => row.id)
    .filter((id) => id !== args.excludeCampaignId);
  if (campaignIds.length === 0) {
    return [];
  }
  const rows = await tx.query.LinkInvitationRecipient.findMany({
    columns: {
      recipientEmail: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.campaignId, campaignIds),
          notInArray(t.status, ["REVOKED", "EXPIRED"]),
        ),
    },
  });
  return [...new Set(rows.map((row) => row.recipientEmail.toLowerCase()))];
}
export type UrlRecipient = {
  id: string;
  recipientEmail: string;
  createdAt: Date;
  childLink: LinkUrlParts | null;
  campaign: {
    link: LinkUrlParts;
  };
};

export function senderCopyUrl(recipient: UrlRecipient): string {
  // Per-recipient mode: copy the recipient's own child link identity,
  // not the locked parent (whose allow-list the sender is not on).
  return resolveLinkBaseUrl(recipient.childLink ?? recipient.campaign.link);
}
