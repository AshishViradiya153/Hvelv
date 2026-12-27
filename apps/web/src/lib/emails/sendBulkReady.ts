import "server-only";

import { miscMsgs } from "@hvelv/emails/lib/miscMessages";
import BulkDownloadReadyEmail from "@hvelv/emails/templates/bulkDownloadReady";

import { emailKey, hashEmailAnchor } from "@/lib/emails/keys";
import { sendLocalizedEmail } from "@/lib/emails/sendLocalized";

export async function sendBulkReadyEmail(params: {
  to: string;
  exportTitle: string;
  downloadsUrl: string;
  jobId?: string | undefined;
  expiresAt?: Date | null | undefined;
}): Promise<void> {
  await sendLocalizedEmail({
    idempotencyKey: emailKey(
      "bulk-ready",
      params.jobId ?? hashEmailAnchor(params.downloadsUrl),
      // Recipient, not URL: a slug/origin rename must not mint a new send.
      hashEmailAnchor(params.to),
    ),
    fromLocalPart: "noreply",
    to: params.to,
    subject: miscMsgs.subjectBulkReady,
    subjectValues: { exportTitle: params.exportTitle },
    render: ({ i18n, timeZone }) =>
      BulkDownloadReadyEmail({
        i18n,
        exportTitle: params.exportTitle,
        downloadsUrl: params.downloadsUrl,
        expiresAt: params.expiresAt,
        timeZone,
      }),
  });
}
