import "server-only";

import { db, eq, notInArray } from "@hvelv/db";
import { LinkInvitationRecipient } from "@hvelv/db/schema";

import { mergeStatus } from "@/features/sharing/server/invitations/tokens/status";
import {
  INACTIVE_RECIPIENT_STATUSES,
  isInactiveStatus,
} from "@/features/sharing/shared/invitations/shared.ts";
import { andAll } from "@/lib/db/sqlPredicates";

import { fileRequestWhere, invitationWhere } from "./recipientLookup";

export async function markViewed(args: {
  linkId: string;
  viewerEmail?: string | null | undefined;
  viewedAt?: Date | undefined;
  linkTypeContext?: "FILE_REQUEST" | undefined;
}): Promise<void> {
  const viewedAt = args.viewedAt ?? new Date();
  const email = args.viewerEmail?.trim().toLowerCase() || undefined;

  // No email: only child-link matches may be marked (anonymous views
  // must not attribute to the newest invitee).
  const recipient = !email
    ? await db.query.LinkInvitationRecipient.findFirst({
        where: {
          RAW: (t) =>
            andAll(
              eq(t.childLinkId, args.linkId),
              notInArray(t.status, [...INACTIVE_RECIPIENT_STATUSES]),
            ),
        },
        orderBy: { createdAt: "desc", id: "desc" },
      })
    : await db.query.LinkInvitationRecipient.findFirst({
        where: {
          RAW: (t) =>
            args.linkTypeContext === "FILE_REQUEST"
              ? fileRequestWhere(args.linkId, t, email)
              : invitationWhere(args.linkId, t, email, undefined),
        },
        orderBy: { createdAt: "desc", id: "desc" },
      });

  if (!recipient) return;

  await db
    .update(LinkInvitationRecipient)
    .set({
      status: mergeStatus(recipient.status, "VIEWED"),
      firstViewedAt: recipient.firstViewedAt ?? viewedAt,
      updatedAt: new Date(),
    })
    // CAS on the snapshot status: a concurrent revoke must not be
    // resurrected by this stale-snapshot merge.
    .where(
      andAll(
        eq(LinkInvitationRecipient.id, recipient.id),
        eq(LinkInvitationRecipient.status, recipient.status),
      ),
    );
}

export async function markUploaded(args: {
  linkId: string;
  viewerEmail?: string | null | undefined;
  uploadedAt?: Date | undefined;
}): Promise<void> {
  const uploadedAt = args.uploadedAt ?? new Date();
  const email = args.viewerEmail?.trim().toLowerCase() || undefined;

  const recipient = await db.query.LinkInvitationRecipient.findFirst({
    where: {
      RAW: (t) => fileRequestWhere(args.linkId, t, email),
    },
    orderBy: { createdAt: "desc", id: "desc" },
  });

  if (!recipient) return;

  await db
    .update(LinkInvitationRecipient)
    .set({
      status: mergeStatus(recipient.status, "UPLOADED"),
      firstViewedAt: recipient.firstViewedAt ?? uploadedAt,
      updatedAt: new Date(),
    })
    .where(
      andAll(
        eq(LinkInvitationRecipient.id, recipient.id),
        eq(LinkInvitationRecipient.status, recipient.status),
      ),
    );
}

export async function markExpired(args: {
  recipientId: string;
  inviteTokenHash: string;
  email: string;
}): Promise<void> {
  const recipient = await db.query.LinkInvitationRecipient.findFirst({
    columns: { id: true, status: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, args.recipientId),
          eq(t.inviteTokenHash, args.inviteTokenHash),
          eq(t.recipientEmail, args.email),
          notInArray(t.status, [...INACTIVE_RECIPIENT_STATUSES]),
        ),
    },
  });

  if (!recipient) return;

  await db
    .update(LinkInvitationRecipient)
    .set({
      status: mergeStatus(recipient.status, "EXPIRED"),
      updatedAt: new Date(),
    })
    .where(
      andAll(
        eq(LinkInvitationRecipient.id, recipient.id),
        eq(LinkInvitationRecipient.status, recipient.status),
      ),
    );
}

export async function markClicked(recipientId: string): Promise<void> {
  const recipient = await db.query.LinkInvitationRecipient.findFirst({
    columns: { status: true, firstClickedAt: true },
    where: { id: recipientId },
  });
  if (!recipient || isInactiveStatus(recipient.status)) {
    return;
  }

  await db
    .update(LinkInvitationRecipient)
    .set({
      status: mergeStatus(recipient.status, "CLICKED"),
      firstClickedAt: recipient.firstClickedAt ?? new Date(),
      updatedAt: new Date(),
    })
    .where(
      andAll(
        eq(LinkInvitationRecipient.id, recipientId),
        eq(LinkInvitationRecipient.status, recipient.status),
      ),
    );
}
