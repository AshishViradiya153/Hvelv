import "server-only";

import { notifyMsgs } from "@hvelv/emails/lib/notifyMessages";
import DomainInvalidNotification from "@hvelv/emails/templates/domainInvalid";

import { emailKey, hashEmailAnchor } from "@/lib/emails/keys";
import { notificationPreferencesUrl } from "@/lib/emails/notifyLink";
import { sendLocalizedEach } from "@/lib/emails/sendLocalized";
import { getAppUrl } from "@/lib/env/envAccessors";
import { orgSettingsUrl } from "@/lib/utils/routes/settingsRoutes";

interface DomainInvalidMail {
  emails: string[];
  domain: string;
  organizationSlug: string;
  invalidDays: number;
  type: "first" | "second";
  /** Domain-row updatedAt epoch: re-invalidation re-notifies (see handler). */
  epoch: string;
}

export async function sendDomainInvalidEmail(
  params: DomainInvalidMail,
): Promise<void> {
  const { emails, domain, organizationSlug, invalidDays, type, epoch } = params;

  const recipientEmails = emails.filter(
    (e) => typeof e === "string" && !!e.trim(),
  );
  if (recipientEmails.length === 0) {
    return;
  }

  const baseUrl = getAppUrl();
  const domainSettingsUrl = `${baseUrl}${orgSettingsUrl(organizationSlug, "domain")}`;
  const reminderKind = type === "first" ? "first" : "last";
  const daysUntilRemoval =
    type === "first" ? Math.max(0, 28 - invalidDays) : undefined;

  if (process.env.NODE_ENV !== "production") {
    console.warn(
      `📧 [DEV] Would send domain invalid notification (${type}) to ${recipientEmails.length} recipient(s)`,
      { domain, organizationSlug, invalidDays },
    );
    return;
  }

  try {
    await sendLocalizedEach(recipientEmails, {
      listUnsubscribe: notificationPreferencesUrl("", organizationSlug),
      idempotencyKeyFor: (to) =>
        emailKey(
          "domain-invalid",
          hashEmailAnchor(domain),
          type,
          epoch,
          hashEmailAnchor(to),
        ),
      fromLocalPart: "notifications",
      subject: notifyMsgs.subjectDomainInvalid,
      render: ({ i18n }) =>
        DomainInvalidNotification({
          i18n,
          domain,
          domainSettingsUrl,
          invalidDays,
          reminderKind,
          daysUntilRemoval,
        }),
    });
    console.warn(
      `✅ Domain invalid notification (${type}) sent to ${recipientEmails.length} recipient(s)`,
    );
  } catch (error) {
    console.error("❌ Failed to send domain invalid notification:", error);
    throw error;
  }
}
