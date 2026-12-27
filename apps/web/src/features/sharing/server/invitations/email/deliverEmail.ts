import "server-only";

import { and, db, eq, exists, gt, ne, sql } from "@hvelv/db";
import {
  LinkInvitationCampaign,
  LinkInvitationRecipient,
} from "@hvelv/db/schema";

import { logInviteAudit } from "@/features/sharing/server/invitations/audit";
import {
  senderCopyUrl,
  type UrlRecipient,
} from "@/features/sharing/server/invitations/campaigns/orchestrator";
import { materializeRecipient } from "@/features/sharing/server/invitations/recipients/materializeRecipient";
import {
  appendInviteToUrl,
  isInviteExpired,
  issueInviteToken,
} from "@/features/sharing/server/invitations/tokens/inviteToken";
import {
  resolveLinkBaseUrl,
  type LinkUrlParts,
} from "@/features/sharing/server/invitations/tokens/resolveUrl";
import {
  parseSecurityMeta,
  type SecurityMeta,
} from "@/features/sharing/server/invitations/tokens/securityMeta";
import { mergeStatus } from "@/features/sharing/server/invitations/tokens/status";
import {
  canRemind,
  canResend,
  INACTIVE_STATUSES,
  lastSentAt,
  REMINDER_MIN_INTERVAL_MS,
} from "@/features/sharing/shared/invitations/shared.ts";
import { mapWithConcurrency } from "@/lib/async/mapWithConcurrency";
import { andAll } from "@/lib/db/sqlPredicates";
import { sendInviteEmail } from "@/lib/emails/sendInvite";

const recipientWith = {
  Link: {
    columns: { id: true, key: true },
    with: { Domain: { columns: { slug: true } } },
  },
  LinkInvitationCampaign: {
    with: {
      User: { columns: { name: true, email: true } },
      Link: {
        with: {
          document_documentId: { columns: { name: true } },
          dataRoom: { columns: { name: true } },
          Organization: { columns: { name: true } },
          Domain: { columns: { slug: true } },
        },
      },
      Organization: {
        columns: { name: true },
      },
    },
  },
} as const;

type RawRecipient = NonNullable<Awaited<ReturnType<typeof loadRecipientRaw>>>;

type LoadedRecipient = RawRecipient & {
  childLink: LinkUrlParts | null;
  campaign: {
    linkTypeContext: RawRecipient["LinkInvitationCampaign"]["linkTypeContext"];
    customMessage: string | null;
    subject: string;
    status: RawRecipient["LinkInvitationCampaign"]["status"];
    organizationId: string;
    linkId: string;
    distributionMode: RawRecipient["LinkInvitationCampaign"]["distributionMode"];
    metadata: RawRecipient["LinkInvitationCampaign"]["metadata"];
    sentByUser: { name: string | null; email: string } | null;
    link: LinkUrlParts & {
      document: { name: string } | null;
      dataRoom: { name: string } | null;
      organization: { name: string } | null;
    };
    organization: {
      name: string;
    };
  };
};

function toLinkUrlParts(link: {
  id: string;
  key: string | null;
  Domain?: { slug: string | null } | null | undefined;
}): LinkUrlParts {
  return {
    id: link.id,
    key: link.key,
    domain: link.Domain?.slug != null ? { slug: link.Domain.slug } : null,
  };
}

function mapLoadedRecipient(row: RawRecipient): LoadedRecipient {
  const campaign = row.LinkInvitationCampaign;
  const campaignLink = campaign.Link;
  const linkUrlParts = toLinkUrlParts(campaignLink);

  return {
    ...row,
    childLink: row.Link ? toLinkUrlParts(row.Link) : null,
    campaign: {
      linkTypeContext: campaign.linkTypeContext,
      customMessage: campaign.customMessage,
      subject: campaign.subject,
      status: campaign.status,
      organizationId: campaign.organizationId,
      linkId: campaign.linkId,
      distributionMode: campaign.distributionMode,
      metadata: campaign.metadata,
      sentByUser: campaign.User,
      link: {
        ...linkUrlParts,
        document: campaignLink.document_documentId,
        dataRoom: campaignLink.dataRoom,
        organization: campaignLink.Organization,
      },
      organization: {
        name: campaign.Organization.name,
      },
    },
  };
}

async function loadRecipientRaw(recipientId: string, organizationId?: string) {
  return db.query.LinkInvitationRecipient.findFirst({
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, recipientId),
          ...(organizationId
            ? [
                exists(
                  sql`(select 1 from ${LinkInvitationCampaign} where ${LinkInvitationCampaign.id} = ${t.campaignId} and ${LinkInvitationCampaign.organizationId} = ${organizationId})`,
                ),
              ]
            : []),
        ),
    },
    with: recipientWith,
  });
}

function toUrlRecipient(recipient: LoadedRecipient): UrlRecipient {
  return {
    id: recipient.id,
    recipientEmail: recipient.recipientEmail,
    createdAt: recipient.createdAt,
    childLink: recipient.childLink,
    campaign: { link: recipient.campaign.link },
  };
}

async function loadRecipient(recipientId: string, organizationId?: string) {
  const row = await loadRecipientRaw(recipientId, organizationId);
  return row ? mapLoadedRecipient(row) : null;
}

function buildEmailPayload(
  recipient: LoadedRecipient,
  url: string,
  to: string,
  isReminder?: boolean,
) {
  const campaign = recipient.campaign;
  const link = campaign.link;
  const org = campaign.organization;
  const contentName =
    link.dataRoom?.name ?? link.document?.name ?? "Shared content";
  const security: SecurityMeta = parseSecurityMeta(campaign.metadata) ?? {
    emailProtected: true,
    emailAuthenticated: false,
    hasPassword: false,
    enableAgreement: false,
    expiresAt: null,
    allowDownload: false,
  };

  return {
    to,
    linkTypeContext: campaign.linkTypeContext,
    organizationName: org.name,
    senderName: campaign.sentByUser?.name ?? org.name,
    senderEmail: campaign.sentByUser?.email ?? "",
    contentName,
    customMessage: campaign.customMessage,
    inviteUrl: url,
    replyTo: campaign.sentByUser?.email ?? "",
    brandLogoUrl: null,
    security,
    isReminder,
    subjectOverride: isReminder ? undefined : campaign.subject,
  };
}

function buildInviteUrl(
  recipient: LoadedRecipient,
  issued: { token: string; hash: string },
): string {
  const link = recipient.childLink ?? recipient.campaign.link;
  return appendInviteToUrl(resolveLinkBaseUrl(link), issued.token);
}

async function sendToRecipient(
  recipient: LoadedRecipient,
  to: string,
  options?: {
    isResend?: boolean | undefined;
    isReminder?: boolean | undefined;
    /** Owning run nonce (bulk/inline launches); a superseded run aborts. */
    nonce?: string | null | undefined;
  },
): Promise<{ success: boolean; error?: string | undefined }> {
  const isResend = options?.isResend ?? false;
  const isReminder = options?.isReminder ?? false;
  const trackFollowUp = isResend || isReminder;
  if (recipient.status === "REVOKED") {
    return { success: false, error: "Recipient not found or revoked" };
  }
  if (recipient.status === "EXPIRED" && !trackFollowUp) {
    return { success: false, error: "Invitation link has expired" };
  }
  if (
    trackFollowUp &&
    (recipient.status === "VIEWED" ||
      recipient.status === "UPLOADED" ||
      recipient.firstViewedAt != null)
  ) {
    return { success: false, error: "Invitation already viewed" };
  }

  if (isReminder && isInviteExpired(recipient.createdAt)) {
    await db
      .update(LinkInvitationRecipient)
      .set({
        status: mergeStatus(recipient.status, "EXPIRED"),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(LinkInvitationRecipient.id, recipient.id),
          eq(LinkInvitationRecipient.status, recipient.status),
        ),
      );
    return {
      success: false,
      error: "Invitation link has expired. Resend to renew it.",
    };
  }

  let activeRecipient = recipient;
  let firstSendToken: { token: string; hash: string } | null = null;
  if (!trackFollowUp && !recipient.inviteTokenHash) {
    firstSendToken = await materializeRecipient({
      recipientId: recipient.id,
      recipientEmail: recipient.recipientEmail,
      createdAt: recipient.createdAt,
      childLinkId: recipient.childLinkId,
      inviteTokenHash: recipient.inviteTokenHash,
      organizationId: recipient.campaign.organizationId,
      linkId: recipient.campaign.linkId,
      distributionMode: recipient.campaign.distributionMode,
    });
    const reloaded = await loadRecipient(recipient.id);
    if (reloaded) activeRecipient = reloaded;
  }

  const rotatedToken =
    isResend || !firstSendToken
      ? issueInviteToken(
          activeRecipient,
          (activeRecipient.childLink ?? activeRecipient.campaign.link).id,
          // Resending an expired invite renews its 30d window (a live
          // window is never extended by resends).
          { renewIfExpired: isResend },
        )
      : firstSendToken;

  // Re-read status; the bulk snapshot may be stale.
  const currentState = await db.query.LinkInvitationRecipient.findFirst({
    columns: { status: true },
    where: { id: recipient.id },
    with: {
      LinkInvitationCampaign: {
        columns: { status: true, triggerRunId: true },
      },
    },
  });
  if (
    !currentState ||
    currentState.status === "REVOKED" ||
    currentState.LinkInvitationCampaign.status === "CANCELLED"
  ) {
    return { success: false, error: "Invitation is no longer active" };
  }
  // A newer run owns the campaign (stale takeover): this zombie run must
  // not send, or recipients get duplicates and token hashes flip-flop.
  if (
    options?.nonce &&
    currentState.LinkInvitationCampaign.triggerRunId !== options.nonce
  ) {
    return { success: false, error: "Superseded by a newer send" };
  }

  // Persist the rotated hash BEFORE sending (CAS claim on snapshot hash+status): a crash between
  // send and persist must not strand the emailed token, and a concurrent claim must win, not double-send.
  const claimed = await db
    .update(LinkInvitationRecipient)
    .set({
      inviteTokenHash: rotatedToken.hash,
      // Renewal re-anchors the window/token (materializeRecipient parity);
      // without this the next reminder reads the stale createdAt and kills
      // the live token as EXPIRED.
      ...(isResend && isInviteExpired(activeRecipient.createdAt)
        ? { createdAt: new Date() }
        : {}),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(LinkInvitationRecipient.id, activeRecipient.id),
        eq(
          LinkInvitationRecipient.inviteTokenHash,
          activeRecipient.inviteTokenHash,
        ),
        eq(LinkInvitationRecipient.status, currentState.status),
      ),
    )
    .returning({ id: LinkInvitationRecipient.id });
  if (claimed.length === 0) {
    return { success: false, error: "Superseded by a concurrent send" };
  }

  try {
    const { id: resendId } = await sendInviteEmail({
      ...buildEmailPayload(
        activeRecipient,
        buildInviteUrl(activeRecipient, rotatedToken),
        to,
        isReminder,
      ),
      idempotencyKey: `invite:${activeRecipient.id}:${rotatedToken.hash}`,
    });

    // CAS on the claimed status: a revoke/view landing mid-send must not
    // be overwritten back to SENT by this stale-snapshot merge.
    await db
      .update(LinkInvitationRecipient)
      .set({
        status: mergeStatus(activeRecipient.status, "SENT"),
        sentAt: activeRecipient.sentAt ?? new Date(),
        inviteTokenHash: rotatedToken.hash,
        ...(resendId ? { resendId } : {}),
        resendCount: trackFollowUp
          ? sql`${LinkInvitationRecipient.resendCount} + 1`
          : activeRecipient.resendCount,
        lastResentAt: trackFollowUp ? new Date() : activeRecipient.lastResentAt,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(LinkInvitationRecipient.id, activeRecipient.id),
          eq(LinkInvitationRecipient.status, currentState.status),
          eq(LinkInvitationRecipient.inviteTokenHash, rotatedToken.hash),
        ),
      );

    return { success: true };
  } catch (error) {
    // The rotated hash was committed pre-send; an unsent token is inert
    // (the next resend rotates again), so no restore is needed.
    console.error("[invitation] deliver failed", recipient.id, error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Send failed",
    };
  }
}

export async function deliverEmail(args: {
  recipientId: string;
  organizationId?: string | undefined;
  isResend?: boolean | undefined;
  isReminder?: boolean | undefined;
  requireResendable?: boolean | undefined;
}): Promise<{ success: boolean; error?: string | undefined }> {
  const recipient = await loadRecipient(args.recipientId, args.organizationId);

  if (!recipient) {
    return { success: false, error: "Invitation not found" };
  }
  // State machine is enforced here, not by callers: resend requires canResend.
  if (
    (args.isResend || args.requireResendable) &&
    !canResend(
      recipient.status,
      recipient.firstViewedAt,
      recipient.campaign.status,
    )
  ) {
    return { success: false, error: "Cannot resend this invitation" };
  }
  if (
    args.isReminder &&
    !canRemind(
      recipient.status,
      recipient.firstViewedAt,
      recipient.bouncedAt ?? recipient.complainedAt,
    )
  ) {
    return { success: false, error: "Cannot remind this recipient" };
  }
  if (args.isResend) {
    // Resends rotate the token: throttle like reminders against inbox spam.
    const last = lastSentAt(recipient.sentAt, recipient.lastResentAt);
    if (last && Date.now() - last.getTime() < REMINDER_MIN_INTERVAL_MS) {
      return {
        success: false,
        error: "Resend is available 30 minutes after the last email was sent",
      };
    }
  }
  if (
    !args.isReminder &&
    (INACTIVE_STATUSES as readonly string[]).includes(recipient.campaign.status)
  ) {
    return { success: false, error: "Campaign is not active" };
  }

  const result = await sendToRecipient(recipient, recipient.recipientEmail, {
    isResend: args.isResend,
    isReminder: args.isReminder,
  });
  logInviteAudit({
    action: result.success
      ? args.isResend
        ? "recipient_resent"
        : args.isReminder
          ? "recipient_reminded"
          : "recipient_sent"
      : "recipient_send_failed",
    organizationId: recipient.campaign.organizationId,
    campaignId: recipient.campaignId,
    recipientId: recipient.id,
    linkId: recipient.campaign.linkId,
    email: recipient.recipientEmail,
    detail:
      result.success && args.isResend && isInviteExpired(recipient.createdAt)
        ? "renewed"
        : (result.error ?? null),
  });
  return result;
}

export async function deliverAll(
  campaignId: string,
  nonce?: string | null | undefined,
): Promise<{
  sent: number;
  failed: number;
}> {
  const campaignRow = await db.query.LinkInvitationCampaign.findFirst({
    columns: { status: true },
    where: { id: campaignId },
  });
  if (!campaignRow || campaignRow.status === "CANCELLED") {
    return { sent: 0, failed: 0 };
  }

  // Keyset paging bounds memory on mega-campaigns. Failed sends stay
  // PENDING behind the cursor (no livelock); final count reports them.
  let sent = 0;
  let failed = 0;
  let cursor: string | null = null;
  for (;;) {
    const rawRecipients = await db.query.LinkInvitationRecipient.findMany({
      where: {
        RAW: (t) =>
          andAll(
            eq(t.campaignId, campaignId),
            eq(t.status, "PENDING"),
            ...(cursor ? [gt(t.id, cursor)] : []),
          ),
      },
      orderBy: { id: "asc" },
      limit: 500,
      with: recipientWith,
    });
    if (rawRecipients.length === 0) break;
    cursor = rawRecipients[rawRecipients.length - 1]?.id ?? cursor;
    const recipients = rawRecipients.map(mapLoadedRecipient);
    const deliveryResults = await mapWithConcurrency(
      recipients,
      5,
      (recipient) =>
        sendToRecipient(recipient, recipient.recipientEmail, { nonce }),
    );
    for (const result of deliveryResults) {
      if (result.success) sent++;
      else failed++;
    }
    if (rawRecipients.length < 500) break;
  }

  const pendingRemaining = await db.$count(
    LinkInvitationRecipient,
    and(
      eq(LinkInvitationRecipient.campaignId, campaignId),
      eq(LinkInvitationRecipient.status, "PENDING"),
    ),
  );

  const campaignStatus =
    pendingRemaining > 0 || failed > 0 ? "PARTIAL_FAILURE" : "SENT";

  // Never resurrect a campaign cancelled mid-send back to SENT, and never
  // let a superseded run (stale nonce) overwrite the owning run's status.
  await db
    .update(LinkInvitationCampaign)
    .set({
      status: campaignStatus,
      triggerRunId: null,
      sentAt: new Date(),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(LinkInvitationCampaign.id, campaignId),
        ne(LinkInvitationCampaign.status, "CANCELLED"),
        ...(nonce ? [eq(LinkInvitationCampaign.triggerRunId, nonce)] : []),
      ),
    );

  return { sent, failed };
}

export async function maybeSenderCopy(args: {
  campaignId: string;
  sendCopyToSender: boolean;
  senderEmail: string | null | undefined;
}): Promise<void> {
  if (!args.sendCopyToSender || !args.senderEmail) return;
  await deliverSenderCopy({
    campaignId: args.campaignId,
    senderEmail: args.senderEmail,
  }).catch(() => undefined);
}

async function deliverSenderCopy(args: {
  campaignId: string;
  senderEmail: string;
}): Promise<{ success: boolean; error?: string | undefined }> {
  const row = await db.query.LinkInvitationRecipient.findFirst({
    where: { campaignId: args.campaignId },
    orderBy: { createdAt: "asc", id: "asc" },
    with: recipientWith,
  });

  if (!row) {
    return { success: false, error: "No recipients" };
  }

  const recipient = mapLoadedRecipient(row);

  try {
    await sendInviteEmail({
      ...buildEmailPayload(
        recipient,
        senderCopyUrl(toUrlRecipient(recipient)),
        args.senderEmail,
      ),
      idempotencyKey: `sender-copy:${args.campaignId}`,
    });
    return { success: true };
  } catch (error) {
    console.error("[invitation] sender copy failed", args.campaignId, error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Send failed",
    };
  }
}
