import "server-only";

import { waitUntil } from "@vercel/functions";

import {
  afterCommit,
  eq,
  exists,
  inArray,
  notInArray,
  sql,
  type InvitationDistributionMode,
  type TxClient,
} from "@hvelv/db";
import {
  Link,
  LinkInvitationCampaign,
  LinkInvitationRecipient,
} from "@hvelv/db/schema";

import { isEmailMatched } from "@/features/auth";
import { revalidateLinks } from "@/features/links/server";
import { emit, notifyLinkDisabled } from "@/features/notifications/server";
import { logInviteAudit } from "@/features/sharing/server/invitations/audit";
import { andAll } from "@/lib/db/sqlPredicates";

import { deactivateChildLinks } from "./childLink";

function accessListsAfterBlock(
  allowList: string[],
  denyList: string[],
  email: string,
): { allowList: string[]; denyList: string[] } | null {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) return null;

  // Only remove the exact email entry. Domain patterns (e.g. "@acme.com")
  // must survive revoking a single address.
  const nextAllowList = allowList.filter(
    (entry) => entry.trim().toLowerCase() !== normalizedEmail,
  );
  const alreadyDenied = denyList.some((entry) =>
    isEmailMatched(normalizedEmail, entry),
  );
  const nextDenyList = alreadyDenied
    ? denyList
    : [...denyList, normalizedEmail];

  if (
    nextAllowList.length === allowList.length &&
    nextDenyList.length === denyList.length
  ) {
    return null;
  }

  return { allowList: nextAllowList, denyList: nextDenyList };
}

async function blockEmailsOnParentLink(
  tx: TxClient,
  linkId: string,
  emails: readonly string[],
): Promise<boolean> {
  if (emails.length === 0) return false;

  const link = await tx.query.Link.findFirst({
    columns: { allowList: true, denyList: true },
    where: { id: linkId },
  });
  if (!link) return false;

  let allowList = link.allowList ?? [];
  let denyList = link.denyList ?? [];
  let changed = false;
  for (const email of emails) {
    const next = accessListsAfterBlock(allowList, denyList, email);
    if (!next) continue;
    allowList = next.allowList;
    denyList = next.denyList;
    changed = true;
  }
  if (!changed) return false;

  await tx
    .update(Link)
    .set({
      allowList,
      denyList,
      enableDenyList: denyList.length > 0,
      updatedAt: new Date(),
    })
    .where(eq(Link.id, linkId));
  await revalidateLinks(tx, [linkId]);
  return true;
}

async function blockEmailOnParentLink(
  tx: TxClient,
  linkId: string,
  email: string,
): Promise<boolean> {
  return blockEmailsOnParentLink(tx, linkId, [email]);
}

async function hasOtherActiveInvite(
  tx: TxClient,
  parentLinkId: string,
  email: string,
  excludeRecipientId: string,
): Promise<boolean> {
  const normalized = email.trim().toLowerCase();
  const row = await tx.query.LinkInvitationRecipient.findFirst({
    columns: { id: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.recipientEmail, normalized),
          notInArray(t.status, ["REVOKED", "EXPIRED"]),
          sql`${t.id} != ${excludeRecipientId}`,
          exists(
            sql`(select 1 from ${LinkInvitationCampaign} where ${LinkInvitationCampaign.id} = ${t.campaignId} and ${LinkInvitationCampaign.linkId} = ${parentLinkId})`,
          ),
        ),
    },
  });
  return row != null;
}

async function findEmailsMissingInvite(
  tx: TxClient,
  parentLinkId: string,
  recipients: ReadonlyArray<{
    id: string;
    recipientEmail: string;
  }>,
): Promise<string[]> {
  const emailsByNormalized = new Map<string, string>();
  for (const { recipientEmail } of recipients) {
    const normalized = recipientEmail.trim().toLowerCase();
    if (normalized && !emailsByNormalized.has(normalized)) {
      emailsByNormalized.set(normalized, recipientEmail);
    }
  }
  if (emailsByNormalized.size === 0) return [];

  const revokedIds = recipients.map((recipient) => recipient.id);
  const activeRows = await tx.query.LinkInvitationRecipient.findMany({
    columns: { id: true, recipientEmail: true },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.recipientEmail, [...emailsByNormalized.keys()]),
          notInArray(t.status, ["REVOKED", "EXPIRED"]),
          notInArray(t.id, revokedIds),
          exists(
            sql`(select 1 from ${LinkInvitationCampaign} where ${LinkInvitationCampaign.id} = ${t.campaignId} and ${LinkInvitationCampaign.linkId} = ${parentLinkId})`,
          ),
        ),
    },
  });

  const emailsWithActiveInvite = new Set(
    activeRows.map((row) => row.recipientEmail.trim().toLowerCase()),
  );
  return [...emailsByNormalized]
    .filter(([normalized]) => !emailsWithActiveInvite.has(normalized))
    .map(([, email]) => email);
}

export async function revokeCampaignAccess(
  tx: TxClient,
  campaignId: string,
): Promise<{ linkId: string | null; changed: boolean }> {
  const campaign = await tx.query.LinkInvitationCampaign.findFirst({
    columns: { linkId: true, distributionMode: true },
    where: { id: campaignId },
  });
  if (!campaign) return { linkId: null, changed: false };

  const recipients = await tx.query.LinkInvitationRecipient.findMany({
    columns: { id: true, recipientEmail: true, childLinkId: true },
    where: { campaignId },
  });
  await deactivateChildLinks(
    tx,
    recipients.map((recipient) => recipient.childLinkId),
  );

  let changed = false;
  if (campaign.distributionMode === "SINGLE_LINK") {
    await tx
      .select({ id: Link.id })
      .from(Link)
      .where(eq(Link.id, campaign.linkId))
      .for("update")
      .limit(1);

    const revokedAt = new Date();
    await tx
      .update(LinkInvitationRecipient)
      .set({ status: "REVOKED", revokedAt, updatedAt: revokedAt })
      .where(eq(LinkInvitationRecipient.campaignId, campaignId));

    const emailsToBlock = await findEmailsMissingInvite(
      tx,
      campaign.linkId,
      recipients,
    );
    changed = await blockEmailsOnParentLink(tx, campaign.linkId, emailsToBlock);
  } else {
    const revokedAt = new Date();
    await tx
      .update(LinkInvitationRecipient)
      .set({ status: "REVOKED", revokedAt, updatedAt: revokedAt })
      .where(eq(LinkInvitationRecipient.campaignId, campaignId));
  }

  return { linkId: campaign.linkId, changed };
}

export async function revokeRecipient(
  tx: TxClient,
  args: {
    recipientId: string;
    recipientEmail: string;
    childLinkId: string | null;
    distributionMode: InvitationDistributionMode;
    parentLinkId: string;
  },
): Promise<void> {
  await deactivateChildLinks(tx, [args.childLinkId]);

  if (args.distributionMode === "SINGLE_LINK") {
    await tx
      .select({ id: Link.id })
      .from(Link)
      .where(eq(Link.id, args.parentLinkId))
      .for("update")
      .limit(1);
    const stillActive = await hasOtherActiveInvite(
      tx,
      args.parentLinkId,
      args.recipientEmail,
      args.recipientId,
    );
    if (!stillActive) {
      await blockEmailOnParentLink(tx, args.parentLinkId, args.recipientEmail);
    }
  }

  await tx
    .update(LinkInvitationRecipient)
    .set({ status: "REVOKED", revokedAt: new Date(), updatedAt: new Date() })
    .where(eq(LinkInvitationRecipient.id, args.recipientId));

  logInviteAudit({
    action: "recipient_revoked",
    campaignId: null,
    recipientId: args.recipientId,
    linkId: args.parentLinkId,
    email: args.recipientEmail,
  });

  const parent = await tx.query.Link.findFirst({
    columns: { organizationId: true },
    where: { id: args.parentLinkId },
  });
  if (parent?.organizationId) {
    const organizationId: string = parent.organizationId;
    // Deferred past commit (this runs in the caller's tx).
    afterCommit(() =>
      waitUntil(
        emit("link:disabled", () =>
          notifyLinkDisabled({
            organizationId,
            linkId: args.parentLinkId,
            action: "revoked",
          }),
        ),
      ),
    );
  }
}
