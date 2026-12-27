import "server-only";

import { db, eq, inArray } from "@hvelv/db";
import {
  LinkInvitationCampaign,
  LinkInvitationRecipient,
} from "@hvelv/db/schema";

import {
  deactivateChildLinks,
  mapParentLinkForClone,
} from "@/features/sharing/server/invitations/access/childLink";
import {
  lockParentIfNeeded,
  lockParentLink,
  stripDeniedInvitees,
} from "@/features/sharing/server/invitations/access/restrictLinkAccess";
import { logInviteAudit } from "@/features/sharing/server/invitations/audit";
import { clearCampaignSchedule } from "@/features/sharing/server/invitations/campaigns/scheduleCampaign";
import { createRecipient } from "@/features/sharing/server/invitations/recipients/recipientRecords";
import { resolveContent } from "@/features/sharing/server/invitations/templates/resolveTemplate";
import { buildSecurityMeta } from "@/features/sharing/server/invitations/tokens/securityMeta";
import {
  validateEmails,
  validateParentLink,
} from "@/features/sharing/server/invitations/validators";
import {
  PENDING_STATUSES,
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

import {
  findActiveInvitesTx,
  findSiblingActiveEmails,
  parentLinkInviteWith,
} from "./orchestrator";

export interface UpdateCampaignInput {
  campaignId: string;
  organizationId: string;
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

export interface Campaign {
  campaignId: string;
  recipientCount: number;
  status: "SENDING" | "DRAFT" | "SCHEDULED";
  scheduledAt: Date | null;
}

async function loadEditableCampaign(
  campaignId: string,
  organizationId: string,
) {
  const row = await db.query.LinkInvitationCampaign.findFirst({
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, campaignId),
          eq(t.organizationId, organizationId),
          inArray(t.status, [...PENDING_STATUSES]),
        ),
    },
    with: {
      Link: { with: parentLinkInviteWith },
      LinkInvitationRecipients: {
        columns: {
          id: true,
          recipientEmail: true,
          childLinkId: true,
          createdAt: true,
        },
      },
    },
  });

  if (!row) return null;

  const mappedLink = mapParentLinkForClone(row.Link);
  return {
    ...row,
    link: {
      ...mappedLink,
      document: row.Link.document_documentId,
      dataRoom: row.Link.dataRoom,
      organization: row.Link.Organization,
    },
    recipients: row.LinkInvitationRecipients,
  };
}

export async function updateCampaign(input: UpdateCampaignInput): Promise<
  | { success: true; data: Campaign }
  | {
      success: false;
      error: string;
      code?: ScheduleErrorCode | undefined;
    }
> {
  const campaign = await loadEditableCampaign(
    input.campaignId,
    input.organizationId,
  );

  if (!campaign) {
    return { success: false, error: "Campaign not found or cannot be edited" };
  }

  const parentLink = campaign.link;
  const validation = validateParentLink(parentLink);
  if (!validation.ok) {
    return { success: false, error: validation.message };
  }

  const { valid: recipients, invalid } = validateEmails(input.recipientEmails);
  if (invalid.length > 0) {
    return {
      success: false,
      error: `Invalid email address: ${invalid[0]}`,
    };
  }
  if (recipients.length === 0) {
    return { success: false, error: "At least one recipient is required" };
  }

  const linkTypeContext = toInviteContext(parentLink.linkType);
  const contentName =
    parentLink.dataRoom?.name ??
    parentLink.document?.name ??
    parentLink.name ??
    "Shared content";

  const resolved = await resolveContent({
    organizationId: input.organizationId,
    linkTypeContext,
    subject: input.subject.trim() || null,
    customMessage: input.customMessage,
    templateId: input.templateId,
    variables: {
      organizationName: parentLink.organization?.name ?? "Hvelv",
      senderName: input.senderName,
      contentName,
    },
  });

  let timing: ReturnType<typeof resolveCampaignTiming>;
  try {
    timing = resolveCampaignTiming(input.sendMode, input.scheduledAt, {
      defaultSendMode: "draft",
    });
  } catch (error) {
    return {
      success: false,
      error: "Invalid schedule",
      ...(error instanceof ScheduleWindowError ? { code: error.code } : {}),
    };
  }

  const recipientSet = new Set(recipients.map((email) => email.toLowerCase()));
  // NOTE: the recipient diff (added/removed) is recomputed from rows
  // reloaded INSIDE the tx below — this pre-tx snapshot races a concurrent
  // update that the campaign row lock serializes after us.

  const effectiveRestrictOnly =
    linkTypeContext === "DOCUMENT" ? input.restrictOnly : true;

  // Same born-SENDING rule as create: launch owns DRAFT→SENDING.
  const storedStatus = timing.status === "SENDING" ? "DRAFT" : timing.status;
  const storedStatusForSchedule = storedStatus;

  let lockedParent = false;
  const readLockedParent = (): boolean => lockedParent;
  let conflictMessage: string | null = null;
  let previousTriggerRunId: string | null = null;
  const dispatches: Dispatch[] = [];
  const txConflict = await db
    .transaction(async (tx) => {
      try {
        // Row-lock the campaign and re-check editability: the snapshot above
        // is unlocked, so a concurrent launch could otherwise be overwritten
        // back to DRAFT with stale recipients (lost update + double-send).
        const [lockedRow] = await tx
          .select({
            status: LinkInvitationCampaign.status,
            triggerRunId: LinkInvitationCampaign.triggerRunId,
          })
          .from(LinkInvitationCampaign)
          .where(eq(LinkInvitationCampaign.id, campaign.id))
          .for("update")
          .limit(1);
        if (
          !lockedRow ||
          !(PENDING_STATUSES as readonly string[]).includes(lockedRow.status)
        ) {
          conflictMessage = "Campaign changed; reload and try again";
          throw new Error("campaign-changed");
        }
        previousTriggerRunId = lockedRow.triggerRunId;
        // Reload recipients under the campaign lock and diff against them.
        const freshRecipients = await tx.query.LinkInvitationRecipient.findMany(
          {
            columns: {
              id: true,
              recipientEmail: true,
              childLinkId: true,
            },
            where: { campaignId: campaign.id },
          },
        );
        const existingByEmailTx = new Map(
          freshRecipients.map((recipient) => [
            recipient.recipientEmail.toLowerCase(),
            recipient,
          ]),
        );
        const addedTx = recipients.filter(
          (email) => !existingByEmailTx.has(email.toLowerCase()),
        );
        // Lock first: the sibling union below must be read under the same row
        // lock it is written back with, or concurrent campaign edits lose data.
        await lockParentLink(tx, parentLink.id);
        if (addedTx.length > 0) {
          const conflicts = await findActiveInvitesTx(tx, {
            linkId: parentLink.id,
            emails: addedTx,
            excludeCampaignId: campaign.id,
          });
          if (conflicts.length > 0) {
            conflictMessage = `Already invited: ${conflicts.slice(0, 3).join(", ")}. Revoke or resend the existing invite instead.`;
            throw new Error("invite-conflict");
          }
        }

        // Preserve sibling campaigns' access: recomputed allowList must union this campaign's recipients with other
        // active invites on the link, otherwise saving campaign A would lock out campaign B's recipients.
        const siblingEmails = await findSiblingActiveEmails(tx, {
          linkId: parentLink.id,
          excludeCampaignId: campaign.id,
        });
        const lockEmails = [...new Set([...recipients, ...siblingEmails])];
        const nextRecipientSet = new Set(
          recipients.map((email) => email.toLowerCase()),
        );
        const removedEmails = [...existingByEmailTx.keys()].filter(
          (email) => !nextRecipientSet.has(email),
        );

        lockedParent = await lockParentIfNeeded(tx, {
          linkId: parentLink.id,
          emails: lockEmails,
          mode: input.distributionMode,
          restrictOnly: effectiveRestrictOnly,
          removedEmails,
        });
        // Re-invites after revoke must not inherit the deny entry (create parity).
        await stripDeniedInvitees(tx, parentLink.id, recipients);

        await tx
          .update(LinkInvitationCampaign)
          .set({
            templateId: resolved.templateId,
            subject: resolved.subject,
            customMessage: resolved.body || null,
            distributionMode: input.distributionMode,
            linkTypeContext,
            status: storedStatus,
            scheduledAt: storedStatus === "DRAFT" ? null : timing.scheduledAt,
            // Leaving SCHEDULED orphans the delayed run otherwise.
            triggerRunId:
              storedStatus === "SCHEDULED" ? previousTriggerRunId : null,
            sendCopyToSender: input.sendCopyToSender ?? false,
            recipientCount: recipients.length,
            metadata: buildSecurityMeta(parentLink),
            updatedAt: new Date(),
          })
          .where(eq(LinkInvitationCampaign.id, campaign.id));

        for (const existing of freshRecipients) {
          if (recipientSet.has(existing.recipientEmail.toLowerCase())) continue;
          await deactivateChildLinks(tx, [existing.childLinkId]);
          await tx
            .delete(LinkInvitationRecipient)
            .where(eq(LinkInvitationRecipient.id, existing.id));
        }

        const viewerSubjects: ObjectDispatchSubject[] = [];
        for (const email of recipients) {
          if (existingByEmailTx.has(email.toLowerCase())) continue;
          const createdRecipient = await createRecipient(tx, {
            campaignId: campaign.id,
            organizationId: input.organizationId,
            email,
          });
          if (createdRecipient.viewerSubject) {
            viewerSubjects.push(createdRecipient.viewerSubject);
          }
        }
        dispatches.push(
          ...(await buildObjectDispatchBatch({
            tx,
            organizationId: input.organizationId,
            object: "viewer",
            action: "created",
            subjects: viewerSubjects,
          })),
        );
      } catch (error) {
        if (conflictMessage) {
          // Throw so the transaction rolls back; returning would commit.
          throw new CampaignConflictError(conflictMessage);
        }
        throw error;
      }
      return undefined;
    })
    .then(() => null)
    .catch((error: unknown) => {
      if (error instanceof CampaignConflictError) return error.message;
      throw error;
    });

  if (txConflict) {
    return { success: false, error: txConflict };
  }

  enqueueWebhooks(input.organizationId, dispatches);

  if (storedStatusForSchedule !== "SCHEDULED") {
    await clearCampaignSchedule(campaign.id, previousTriggerRunId).catch(
      () => undefined,
    );
  }
  const lockedParentNow = readLockedParent();
  if (lockedParentNow) await clearLinkAuth(parentLink.id);

  logInviteAudit({
    action: "campaign_updated",
    organizationId: input.organizationId,
    campaignId: campaign.id,
    linkId: parentLink.id,
    detail: `updated to ${recipients.length} recipient(s), timing=${timing.status}`,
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
}

class CampaignConflictError extends Error {}
