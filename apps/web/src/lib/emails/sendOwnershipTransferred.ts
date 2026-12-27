import "server-only";

import { miscMsgs } from "@hvelv/emails/lib/miscMessages";
import OwnershipTransferred from "@hvelv/emails/templates/ownershipTransferred";

import { emailKey } from "@/lib/emails/keys";
import { sendLocalizedEmail } from "@/lib/emails/sendLocalized";
import { getAppUrl } from "@/lib/env/envAccessors";

export interface TransferEmailOptions {
  newOwnerEmail: string;
  newOwnerUserId: string;
  newOwnerName: string | null;
  organizationName: string;
  organizationSlug: string;
  previousOwnerName: string | null;
}

export async function sendOwnershipTransferred(
  params: TransferEmailOptions,
): Promise<void> {
  const {
    newOwnerEmail,
    newOwnerUserId,
    newOwnerName,
    organizationName,
    organizationSlug,
    previousOwnerName,
  } = params;

  const baseUrl = getAppUrl();
  const organizationUrl = `${baseUrl}/organization/${organizationSlug}/settings`;

  if (process.env.NODE_ENV !== "production") {
    console.warn("🚀 DEVELOPMENT - Ownership transferred email:", {
      to: newOwnerEmail,
      organizationName,
      previousOwnerName,
      organizationUrl,
    });
    return;
  }

  try {
    await sendLocalizedEmail({
      idempotencyKey: emailKey(
        "ownership-transferred",
        organizationSlug,
        newOwnerUserId,
      ),
      fromLocalPart: "notifications",
      to: newOwnerEmail,
      userId: newOwnerUserId,
      subject: miscMsgs.subjectOwnershipTransferred,
      subjectValues: { organizationName },
      render: ({ i18n }) =>
        OwnershipTransferred({
          i18n,
          userName: newOwnerName,
          organizationName,
          previousOwnerName,
          organizationUrl,
        }),
    });
  } catch (error) {
    console.error("❌ Failed to send ownership transferred email:", error);
  }
}
