import "server-only";

import { miscMsgs } from "@hvelv/emails/lib/miscMessages";
import BulkDownloadFailedEmail from "@hvelv/emails/templates/bulkDownloadFailed";

import { emailKey, hashEmailAnchor } from "@/lib/emails/keys";
import { sendLocalizedEmail } from "@/lib/emails/sendLocalized";

export async function sendBulkFailedEmail(params: {
  to: string;
  exportTitle: string;
  downloadsUrl: string;
  jobId?: string | undefined;
}): Promise<void> {
  await sendLocalizedEmail({
    idempotencyKey: emailKey(
      "bulk-failed",
      params.jobId ?? hashEmailAnchor(params.downloadsUrl),
      // Recipient, not URL: a slug/origin rename must not mint a new send.
      hashEmailAnchor(params.to),
    ),
    fromLocalPart: "noreply",
    to: params.to,
    subject: miscMsgs.subjectBulkFailed,
    subjectValues: { exportTitle: params.exportTitle },
    render: ({ i18n }) =>
      BulkDownloadFailedEmail({
        i18n,
        exportTitle: params.exportTitle,
        downloadsUrl: params.downloadsUrl,
      }),
  });
}
