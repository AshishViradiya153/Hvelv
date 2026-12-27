import "server-only";

import { waitUntil } from "@vercel/functions";

import { db, eq, notInArray } from "@hvelv/db";

import { logInviteAudit } from "@/features/sharing/server/invitations/audit";
import {
  markClicked,
  markExpired,
} from "@/features/sharing/server/invitations/recipients/markViewed";
import { INACTIVE_RECIPIENT_STATUSES } from "@/features/sharing/shared/invitations/shared.ts";
import { andAll } from "@/lib/db/sqlPredicates";

import { hashInviteToken, parseInviteToken } from "./inviteToken";

export interface ResolvedInvite {
  recipientId: string;
  email: string;
}

export async function resolveInvite(
  inviteToken: string | null | undefined,
  currentLinkId: string,
): Promise<ResolvedInvite | null> {
  const trimmed = inviteToken?.trim();
  if (!trimmed) return null;

  const parsed = parseInviteToken(trimmed);
  if (!parsed) return null;

  const { payload, expired } = parsed;
  if (payload.childLinkId !== currentLinkId) return null;

  const tokenHash = hashInviteToken(trimmed);

  if (expired) {
    waitUntil(
      markExpired({
        recipientId: payload.recipientId,
        inviteTokenHash: tokenHash,
        email: payload.email,
      }).catch(() => undefined),
    );
    logInviteAudit({
      action: "recipient_expired",
      recipientId: payload.recipientId,
      linkId: currentLinkId,
      email: payload.email,
    });
    return null;
  }

  const recipient = await db.query.LinkInvitationRecipient.findFirst({
    columns: {
      id: true,
      recipientEmail: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, payload.recipientId),
          eq(t.inviteTokenHash, tokenHash),
          eq(t.recipientEmail, payload.email),
          notInArray(t.status, [...INACTIVE_RECIPIENT_STATUSES]),
        ),
    },
  });

  if (!recipient) return null;

  waitUntil(markClicked(recipient.id).catch(() => undefined));

  return {
    recipientId: recipient.id,
    email: recipient.recipientEmail,
  };
}
