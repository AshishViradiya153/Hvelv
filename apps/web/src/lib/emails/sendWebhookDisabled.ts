import { resolveRoleHolderIds } from "@/lib/api/roleHolders";

import "server-only";

import { db, inArray } from "@hvelv/db";
import { User } from "@hvelv/db/schema";
import { SUPPORT_EMAIL } from "@hvelv/emails/lib/emailConstants";
import { webhookMsgs } from "@hvelv/emails/lib/webhookMessages";
import WebhookEndpointDisabled from "@hvelv/emails/templates/webhookEndpointDisabled";
import { PUBLIC_APP_URL } from "@hvelv/shared/lib/brand";

import { emailKey, hashEmailAnchor } from "@/lib/emails/keys";
import { notificationPreferencesUrl } from "@/lib/emails/notifyLink";
import { isEmailEnabled } from "@/lib/emails/sender";
import { sendLocalizedEach } from "@/lib/emails/sendLocalized";
import { devWhEditUrl } from "@/lib/utils/routes/settingsRoutes";

/** Fire-and-forget from the delivery task: never throws. */
export async function notifyEndpointDisabled(args: {
  organizationId: string;
  webhookId: string;
  failureCount: number;
  lastError: string | null;
}): Promise<void> {
  try {
    if (!isEmailEnabled()) return;

    const { organizationId, webhookId } = args;
    const [endpoint, org] = await Promise.all([
      db.query.WebhookEndpoint.findFirst({
        columns: { targetUrl: true, disabledAt: true },
        where: {
          id: webhookId,
          organizationId,
        },
      }),
      db.query.Organization.findFirst({
        columns: { slug: true, name: true },
        where: { id: organizationId },
      }),
    ]);
    // Re-enabled (or deleted) between the disable and this send.
    if (!endpoint?.disabledAt || !org) return;
    const disabledAtMs = endpoint.disabledAt.getTime();

    const holderIds = await resolveRoleHolderIds(db, organizationId);
    const owners = holderIds.length
      ? await db
          .select({ email: User.email })
          .from(User)
          .where(inArray(User.id, holderIds))
      : [];
    const recipients = [...new Set(owners.map((o) => o.email))];
    if (recipients.length === 0) return;

    const base = PUBLIC_APP_URL;
    const manageUrl = `${base}${devWhEditUrl(org.slug, webhookId)}`;

    await sendLocalizedEach(recipients, {
      listUnsubscribe: notificationPreferencesUrl(organizationId, org.slug),
      idempotencyKeyFor: (to) =>
        emailKey(
          "webhook-disabled",
          webhookId,
          disabledAtMs,
          hashEmailAnchor(to),
        ),
      fromLocalPart: "support",
      replyTo: SUPPORT_EMAIL,
      subject: webhookMsgs.subjectEndpointDisabled,
      render: ({ i18n }) =>
        WebhookEndpointDisabled({
          i18n,
          targetUrl: endpoint.targetUrl,
          failureCount: args.failureCount,
          lastError: args.lastError,
          manageUrl,
        }),
    });
  } catch (error) {
    console.warn("Webhook disable notification failed", error);
  }
}
