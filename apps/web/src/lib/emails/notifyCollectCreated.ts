import "server-only";

import { db } from "@hvelv/db";
import { notifyMsgs } from "@hvelv/emails/lib/notifyMessages";
import CollectLinkCreated from "@hvelv/emails/templates/collectLinkCreated";

import { featureAllowed } from "@/features/billing/server/assertPlanLimit";
import { emailKey, hashEmailAnchor } from "@/lib/emails/keys";
import {
  collectManageUrl,
  linkNotificationEnabled,
  linkNotificationSettingsUrl,
  loadNotifyLink,
} from "@/lib/emails/notifyLink";
import { linkAudienceEmails } from "@/lib/emails/notifyRecipients";
import { sendLocalizedEach } from "@/lib/emails/sendLocalized";

type Input = {
  linkId: string;
  organizationId: string;
  actorUserId?: string | null | undefined;
  createdAt?: Date | string | undefined;
};

export async function notifyCollectCreated(params: Input): Promise<void> {
  const { linkId, organizationId, actorUserId, createdAt } = params;

  const link = await loadNotifyLink(linkId, organizationId);
  if (
    !link ||
    link.linkType !== "FILE_REQUEST_LINK" ||
    !linkNotificationEnabled(link.enableNotification) ||
    // Downgrade pauses notifications at emission; the flag stays on the row.
    !(await featureAllowed(organizationId, "linkNotify"))
  ) {
    return;
  }

  const linkName = link.name?.trim() || "Untitled Link";
  const orgName = link.organization?.name.trim();
  const orgSlug = link.organization?.slug;
  const at = createdAt ? new Date(createdAt) : new Date();
  const manageLink = collectManageUrl(organizationId, orgSlug);
  const manageNotificationsUrl = linkNotificationSettingsUrl(
    organizationId,
    linkId,
    orgSlug,
  );

  const recipientEmails = await linkAudienceEmails(db, {
    organizationId,
    linkId,
    dataRoomId: link.dataRoomId,
    emailKind: "FILE_UPLOADED",
    actorUserId: actorUserId ?? null,
  });
  if (recipientEmails.length === 0) return;

  await sendLocalizedEach(recipientEmails, {
    organizationId,
    listUnsubscribe: manageNotificationsUrl,
    idempotencyKeyFor: (to) =>
      emailKey(
        "collect-created",
        linkId,
        at.toISOString(),
        hashEmailAnchor(to),
      ),
    fromLocalPart: "notifications",
    subject: notifyMsgs.subjectCollectCreated,
    render: ({ i18n, timeZone, hour12 }) =>
      CollectLinkCreated({
        i18n,
        linkName,
        organizationName: orgName || i18n._(notifyMsgs.fallbackOrganization),
        manageLink,
        manageUrl: manageNotificationsUrl,
        createdAt: at,
        timeZone,
        hour12,
      }),
  });
}
