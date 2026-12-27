import "server-only";

import { waitUntil } from "@vercel/functions";

import { db } from "@hvelv/db";
import { notifyMsgs } from "@hvelv/emails/lib/notifyMessages";
import AccessPolicyAlert from "@hvelv/emails/templates/accessPolicyAlert";

import { emailKey, hashEmailAnchor } from "@/lib/emails/keys";
import { sendLocalizedEmail } from "@/lib/emails/sendLocalized";
import { getAppUrl } from "@/lib/env/envAccessors";
import { redis } from "@/lib/redis";
import { deleteIfOwner } from "@/lib/redisScripts";

interface AccessAlertOptions {
  organizationId: string;
  linkId: string;
  linkName: string;
  attemptedEmail: string;
  reason: "ALLOW_LIST_MISS" | "BLOCK_LIST_HIT";
}

async function sendAccessPolicyAlert(
  params: AccessAlertOptions,
): Promise<void> {
  const { organizationId, linkId, linkName, attemptedEmail, reason } = params;

  const [organization, ownerMember, adminMember] = await Promise.all([
    db.query.Organization.findFirst({
      columns: { name: true, slug: true },
      where: { id: organizationId },
    }),
    db.query.Member.findFirst({
      columns: { id: true },
      where: { organizationId, role: "owner" },
      with: {
        User: {
          columns: { email: true },
        },
      },
    }),
    db.query.Member.findFirst({
      columns: { id: true },
      where: { organizationId, role: "admin" },
      orderBy: { createdAt: "asc" },
      with: {
        User: {
          columns: { email: true },
        },
      },
    }),
  ]);

  const adminEmail =
    ownerMember?.User.email.trim() || adminMember?.User.email.trim();
  if (!adminEmail) return;

  const appUrl = getAppUrl();
  const organizationSlug = organization?.slug;
  const linkUrl = organizationSlug
    ? `${appUrl}/organization/${organizationSlug}/links/${linkId}`
    : `${appUrl}/organization/${organizationId}/links/${linkId}`;

  const isBlock = reason === "BLOCK_LIST_HIT";
  const attemptedAt = new Date();

  await sendLocalizedEmail({
    idempotencyKey: emailKey(
      "access-alert",
      linkId,
      reason,
      hashEmailAnchor(attemptedEmail),
    ),
    fromLocalPart: "notifications",
    to: adminEmail,
    subject: isBlock
      ? notifyMsgs.subjectAccessBlock
      : notifyMsgs.subjectAccessAllow,
    render: ({ i18n, timeZone, hour12 }) =>
      AccessPolicyAlert({
        i18n,
        organizationName:
          organization?.name.trim() || i18n._(notifyMsgs.fallbackOrganization),
        linkName,
        attemptedEmail,
        attemptedAt,
        reason,
        linkUrl,
        timeZone,
        hour12,
      }),
  });
}

export function queueAccessPolicyAlert(params: AccessAlertOptions): void {
  waitUntil(
    (async () => {
      let dedupeKey: string | null = null;
      let claimToken: string | null = null;
      if (redis) {
        dedupeKey = `access-alert:${params.linkId}:${params.reason}:${hashEmailAnchor(params.attemptedEmail)}`;
        claimToken = crypto.randomUUID();
        try {
          const claimed = await redis.set(dedupeKey, claimToken, {
            nx: true,
            ex: 24 * 60 * 60,
          });
          if (!claimed) return;
        } catch {
          // Redis down: send without the dedupe claim (fail open, like
          // the other claim sites) instead of dropping the alert.
          dedupeKey = null;
          claimToken = null;
        }
      }
      try {
        await sendAccessPolicyAlert(params);
      } catch (error) {
        // Release the claim so a retry can re-send instead of suppressing
        // this alert for the full 24h window.
        if (redis && dedupeKey && claimToken) {
          await deleteIfOwner(redis, dedupeKey, claimToken).catch(
            () => undefined,
          );
        }
        throw error;
      }
    })().catch((error: unknown) => {
      console.error(
        "[queueAccessPolicyAlert] Failed to send access policy alert:",
        {
          reason: params.reason,
          linkId: params.linkId,
          organizationId: params.organizationId,
          error,
        },
      );
    }),
  );
}
