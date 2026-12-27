import "server-only";

import { notifyMsgs } from "@hvelv/emails/lib/notifyMessages";
import DomainDeletedNotification from "@hvelv/emails/templates/domainDeleted";

import { emailKey, hashEmailAnchor } from "@/lib/emails/keys";
import { notificationPreferencesUrl } from "@/lib/emails/notifyLink";
import { sendLocalizedEach } from "@/lib/emails/sendLocalized";
import { getAppUrl } from "@/lib/env/envAccessors";
import { orgSettingsUrl } from "@/lib/utils/routes/settingsRoutes";

interface DomainDeletedMail {
  emails: string[];
  domain: string;
  organizationSlug: string;
  /** Domain-row updatedAt epoch captured before deletion. */
  epoch: string;
}

export async function sendDomainDeletedEmail(
  params: DomainDeletedMail,
): Promise<void> {
  const { emails, domain, organizationSlug, epoch } = params;

  const recipientEmails = emails.filter(
    (e) => typeof e === "string" && !!e.trim(),
  );
  if (recipientEmails.length === 0) {
    return;
  }

  const baseUrl = getAppUrl();
  const domainSettingsUrl = `${baseUrl}${orgSettingsUrl(organizationSlug, "domain")}`;

  if (process.env.NODE_ENV !== "production") {
    console.warn(
      `📧 [DEV] Would send domain deleted notification to ${recipientEmails.length} recipient(s)`,
      { domain, organizationSlug },
    );
    return;
  }

  try {
    await sendLocalizedEach(recipientEmails, {
      listUnsubscribe: notificationPreferencesUrl("", organizationSlug),
      idempotencyKeyFor: (to) =>
        emailKey(
          "domain-deleted",
          hashEmailAnchor(domain),
          epoch,
          hashEmailAnchor(to),
        ),
      fromLocalPart: "notifications",
      subject: notifyMsgs.subjectDomainDeleted,
      render: ({ i18n }) =>
        DomainDeletedNotification({
          i18n,
          domain,
          domainSettingsUrl,
        }),
    });
    console.warn(
      `✅ Domain deleted notification sent to ${recipientEmails.length} recipient(s)`,
    );
  } catch (error) {
    console.error("❌ Failed to send domain deleted notification:", error);
    throw error;
  }
}
