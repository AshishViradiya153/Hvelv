import { contentScopeForRole } from "@/features/auth";

import "server-only";

import { db, eq } from "@hvelv/db";
import { Link, LinkInvitationRecipient } from "@hvelv/db/schema";

import {
  createChildLink,
  mapParentLinkForClone,
} from "@/features/sharing/server/invitations/access/childLink";
import { parentLinkInviteWith } from "@/features/sharing/server/invitations/campaigns/orchestrator";
import {
  isInviteExpired,
  issueInviteToken,
} from "@/features/sharing/server/invitations/tokens/inviteToken";
import { getActorRoleForUser } from "@/lib/api/roleHolders";

export async function materializeRecipient(args: {
  recipientId: string;
  recipientEmail: string;
  createdAt: Date;
  childLinkId: string | null;
  inviteTokenHash: string;
  organizationId: string;
  linkId: string;
  distributionMode: string;
}): Promise<{ token: string; hash: string } | null> {
  if (args.inviteTokenHash) return null;

  return db.transaction(async (tx) => {
    // Row-lock the recipient so concurrent deliveries serialize: the loser blocks here,
    // then sees the winner's hash below and exits without minting a second child link.
    const locked = await tx
      .select({ id: LinkInvitationRecipient.id })
      .from(LinkInvitationRecipient)
      .where(eq(LinkInvitationRecipient.id, args.recipientId))
      .for("update")
      .limit(1);
    if (locked.length === 0) return null;
    // Re-read inside the tx: a concurrent delivery may have materialized this recipient after our snapshot.
    // Without this, two workers mint two child links and the second hash silently kills the first email's URL.
    const current = await tx.query.LinkInvitationRecipient.findFirst({
      columns: { childLinkId: true, inviteTokenHash: true },
      where: { id: args.recipientId },
      with: {
        LinkInvitationCampaign: { columns: { sentByUserId: true } },
      },
    });
    if (current?.inviteTokenHash) return null;

    let childLinkId = current?.childLinkId ?? args.childLinkId;
    const perRecipient = args.distributionMode === "PER_RECIPIENT_LINK";

    if (!perRecipient) {
      const parentState = await tx.query.Link.findFirst({
        columns: { isArchived: true, isActive: true, expiresAt: true },
        where: { id: args.linkId },
      });
      if (
        !parentState ||
        parentState.isArchived ||
        !parentState.isActive ||
        (parentState.expiresAt !== null && parentState.expiresAt <= new Date())
      ) {
        throw new Error(`Parent link is no longer active: ${args.linkId}`);
      }
    }

    if (perRecipient && !childLinkId) {
      // Lock the parent so a concurrent archive/deactivate cannot slip
      // between this check and child creation.
      const [lockedParent] = await tx
        .select({
          isArchived: Link.isArchived,
          isActive: Link.isActive,
          expiresAt: Link.expiresAt,
        })
        .from(Link)
        .where(eq(Link.id, args.linkId))
        .for("update")
        .limit(1);
      if (!lockedParent) {
        throw new Error(`Link not found: ${args.linkId}`);
      }
      if (
        lockedParent.isArchived ||
        !lockedParent.isActive ||
        (lockedParent.expiresAt !== null &&
          lockedParent.expiresAt <= new Date())
      ) {
        throw new Error(`Parent link is no longer active: ${args.linkId}`);
      }
      const parentLinkRow = await tx.query.Link.findFirst({
        where: { id: args.linkId },
        with: parentLinkInviteWith,
      });
      if (!parentLinkRow) {
        throw new Error(`Link not found: ${args.linkId}`);
      }
      const inviterId = current?.LinkInvitationCampaign.sentByUserId ?? null;
      const inviterActor = inviterId
        ? await getActorRoleForUser(tx, args.organizationId, inviterId).catch(
            () => null,
          )
        : null;
      const child = await createChildLink(
        tx,
        mapParentLinkForClone(parentLinkRow),
        args.organizationId,
        args.recipientEmail,
        inviterActor
          ? {
              userId: inviterId as string,
              scope: contentScopeForRole(inviterActor),
            }
          : null,
      );
      childLinkId = child.id;
    }

    // Aged drafts (created >30d ago, never sent) would otherwise mint a
    // dead-on-arrival token. First issuance starts a fresh window.
    const issuedAt = isInviteExpired(args.createdAt)
      ? new Date()
      : args.createdAt;
    const renewed = issuedAt.getTime() !== args.createdAt.getTime();

    const issued = issueInviteToken(
      {
        id: args.recipientId,
        recipientEmail: args.recipientEmail,
        createdAt: issuedAt,
      },
      childLinkId ?? args.linkId,
    );

    await tx
      .update(LinkInvitationRecipient)
      .set({
        childLinkId,
        inviteTokenHash: issued.hash,
        ...(renewed ? { createdAt: issuedAt } : {}),
        updatedAt: new Date(),
      })
      .where(eq(LinkInvitationRecipient.id, args.recipientId));

    return issued;
  });
}
