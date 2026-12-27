import "server-only";

import { Webhook } from "svix";
import { z } from "zod";

import { and, db, eq, isNull } from "@hvelv/db";
import { LinkInvitationRecipient } from "@hvelv/db/schema";

import {
  emitCount,
  notifyInviteBounced,
} from "@/features/notifications/server";
import { ApiError } from "@/lib/api/errors";
import { env } from "@/lib/env";

import { claimResendEvent, releaseResendEvent } from "./webhookDedupe";

const resendEventSchema = z.object({
  type: z.string().optional(),
  data: z
    .object({
      email_id: z.string().optional(),
      to: z.array(z.string()).optional(),
      bounce: z
        .object({
          // Open string in Resend's SDK (values drift); compare exactly.
          type: z.string().optional(),
        })
        .optional(),
    })
    .optional(),
});

export async function processResendWebhook(
  rawBody: string,
  headers: {
    id: string | null;
    timestamp: string | null;
    signature: string | null;
  },
): Promise<{ ok: boolean; handled: boolean }> {
  const secret = env.RESEND_WEBHOOK_SECRET?.trim();
  if (!secret) {
    throw new Error("RESEND_WEBHOOK_SECRET is not configured");
  }
  if (!headers.id || !headers.timestamp || !headers.signature) {
    // Malformed delivery can never succeed: 400 (no 27h retry storm).
    throw new ApiError({
      code: "bad_request",
      message: "Missing Svix headers",
    });
  }

  const svixHeaders = {
    "svix-id": headers.id,
    "svix-timestamp": headers.timestamp,
    "svix-signature": headers.signature,
  };
  // Accept both secrets during rotation.
  const secrets = [secret, env.RESEND_WEBHOOK_SECRET_PREVIOUS?.trim()].filter(
    (value): value is string => Boolean(value),
  );
  let signed = false;
  for (const candidate of secrets) {
    try {
      // svix@2 verify() is assertion-only (returns undefined in this
      // version): parse the raw body ourselves after it succeeds.
      new Webhook(candidate).verify(rawBody, svixHeaders);
      signed = true;
      break;
    } catch {
      // Try the next secret.
    }
  }
  if (!signed) {
    // Verification failure can never succeed on redelivery (bad sig or
    // stale timestamp): 400, not a retryable 500.
    throw new ApiError({
      code: "bad_request",
      message: "Invalid Resend webhook signature",
    });
  }

  let verifiedPayload: unknown;
  try {
    verifiedPayload = JSON.parse(rawBody) as unknown;
  } catch {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid Resend webhook payload",
    });
  }

  const parsed = resendEventSchema.safeParse(verifiedPayload);
  if (!parsed.success) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid Resend webhook payload",
    });
  }
  const event = parsed.data;

  if (event.type !== "email.bounced" && event.type !== "email.complained") {
    return { ok: true, handled: false };
  }

  const emailId = event.data?.email_id;
  const bounceType = event.data?.bounce?.type;
  if (event.type === "email.bounced" && bounceType === undefined) {
    console.warn(
      "[resend-webhook] bounce without bounce.type (legacy/malformed payload); treating as non-permanent",
    );
  }
  const reason =
    event.type === "email.complained"
      ? ("COMPLAINT" as const)
      : bounceType === "Permanent"
        ? ("BOUNCE" as const)
        : null;

  if (!reason || !emailId) return { ok: true, handled: false };

  let claimed = false;
  try {
    const [orgInvite, linkRecipient] = await Promise.all([
      db.query.Invitation.findFirst({
        columns: {
          id: true,
          organizationId: true,
          email: true,
          inviterId: true,
        },
        where: { resendId: emailId },
      }),
      db.query.LinkInvitationRecipient.findFirst({
        columns: { id: true, recipientEmail: true },
        where: { resendId: emailId },
        with: {
          LinkInvitationCampaign: {
            columns: {
              id: true,
              organizationId: true,
              linkId: true,
              sentByUserId: true,
            },
          },
        },
      }),
    ]);

    const campaign = linkRecipient?.LinkInvitationCampaign;
    if (!orgInvite && !(linkRecipient && campaign)) {
      console.warn("[resend-webhook] bounce without invitation attribution", {
        emailId,
      });
      return { ok: true, handled: false };
    }

    if (linkRecipient) {
      const now = new Date();
      if (event.type === "email.complained") {
        await db
          .update(LinkInvitationRecipient)
          .set({ complainedAt: now, updatedAt: now })
          .where(
            and(
              eq(LinkInvitationRecipient.id, linkRecipient.id),
              isNull(LinkInvitationRecipient.complainedAt),
            ),
          );
      } else {
        await db
          .update(LinkInvitationRecipient)
          .set({ bouncedAt: now, updatedAt: now })
          .where(
            and(
              eq(LinkInvitationRecipient.id, linkRecipient.id),
              isNull(LinkInvitationRecipient.bouncedAt),
            ),
          );
      }
    }

    if (!(await claimResendEvent(headers.id))) {
      return { ok: true, handled: false };
    }
    claimed = true;

    // Count, not boolean: 0 means "nothing to deliver" (no recipients /
    // already delivered) and keeps the claim marker; only null (every
    // attempt failed) releases it for a redelivery.
    const queueNotification = async (): Promise<number | null> => {
      if (orgInvite) {
        return emitCount("invite:bounced", () =>
          notifyInviteBounced({
            organizationId: orgInvite.organizationId,
            email: orgInvite.email,
            inviterId: orgInvite.inviterId,
            referenceId: orgInvite.id,
          }),
        );
      }
      if (linkRecipient && campaign) {
        return emitCount("invite:bounced", () =>
          notifyInviteBounced({
            organizationId: campaign.organizationId,
            email: linkRecipient.recipientEmail,
            inviterId: campaign.sentByUserId,
            referenceId: linkRecipient.id,
          }),
        );
      }
      return 0;
    };
    const notificationQueued = await queueNotification();

    if (notificationQueued === null) {
      await releaseResendEvent(headers.id);
      claimed = false;
      throw new Error("Bounce notification could not be queued");
    }

    return { ok: true, handled: true };
  } catch (error) {
    if (claimed) await releaseResendEvent(headers.id);
    throw error;
  }
}
