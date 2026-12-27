import "server-only";

import { SUPPORT_EMAIL } from "@hvelv/emails/lib/emailConstants";
import { miscMsgs } from "@hvelv/emails/lib/miscMessages";
import AccountGoodbyeEmail from "@hvelv/emails/templates/accountDeletedGoodbye";

import { emailKey, hashEmailAnchor } from "@/lib/emails/keys";
import { isEmailEnabled } from "@/lib/emails/sender";
import { sendLocalizedEmail } from "@/lib/emails/sendLocalized";

export async function sendAccountGoodbye(args: {
  to: string;
  name: string | null;
}): Promise<void> {
  const { to, name } = args;

  if (!isEmailEnabled()) {
    console.warn("Email skipped (Resend not configured) - account goodbye:", {
      recipient: hashEmailAnchor(to).slice(0, 12),
    });
    return;
  }

  await sendLocalizedEmail({
    idempotencyKey: emailKey("account-goodbye", hashEmailAnchor(to)),
    fromLocalPart: "support",
    to,
    replyTo: SUPPORT_EMAIL,
    subject: miscMsgs.subjectAccountGoodbye,
    render: ({ i18n }) =>
      AccountGoodbyeEmail({
        i18n,
        userName: name,
      }),
  });
}
