import "server-only";

import { SUPPORT_EMAIL } from "@hvelv/emails/lib/emailConstants";
import { miscMsgs } from "@hvelv/emails/lib/miscMessages";
import OrgGoodbyeEmail from "@hvelv/emails/templates/orgDeletedGoodbye";

import { emailKey, hashEmailAnchor } from "@/lib/emails/keys";
import { isEmailEnabled } from "@/lib/emails/sender";
import { sendLocalizedEmail } from "@/lib/emails/sendLocalized";

export async function sendOrgGoodbye(args: {
  to: string;
  name: string | null;
  orgName: string;
}): Promise<void> {
  const { to, name, orgName } = args;

  if (!isEmailEnabled()) {
    console.warn("Email skipped (Resend not configured) - org goodbye:", {
      recipient: hashEmailAnchor(to).slice(0, 12),
    });
    return;
  }

  await sendLocalizedEmail({
    idempotencyKey: emailKey(
      "org-goodbye",
      hashEmailAnchor(orgName),
      hashEmailAnchor(to),
    ),
    fromLocalPart: "support",
    to,
    replyTo: SUPPORT_EMAIL,
    subject: miscMsgs.subjectOrgGoodbye,
    subjectValues: { organizationName: orgName },
    render: ({ i18n }) =>
      OrgGoodbyeEmail({
        i18n,
        userName: name,
        organizationName: orgName,
      }),
  });
}
