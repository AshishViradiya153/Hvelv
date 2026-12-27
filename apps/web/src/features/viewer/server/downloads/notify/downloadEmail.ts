import "server-only";

import { getAppOrigin } from "@/lib/env/envAccessors";

function appOrigin(origin?: string | null): string {
  return (origin || getAppOrigin()).replace(/\/+$/, "");
}

export function downloadsPageUrl(args: {
  requesterType: string | null | undefined;
  orgSlug: string;
  linkId?: string | null | undefined;
  jobId?: string | null | undefined;
  origin?: string | null | undefined;
}): string {
  const origin = appOrigin(args.origin);
  if (args.requesterType === "VIEWER" && args.linkId) {
    return `${origin}/view/${args.linkId}?downloads=1`;
  }
  const jobQuery = args.jobId ? `?job=${encodeURIComponent(args.jobId)}` : "";
  return `${origin}/organization/${args.orgSlug}/downloads${jobQuery}`;
}

export async function sendExportReadyEmail(args: {
  to: string;
  exportTitle: string;
  downloadsUrl: string;
  jobId?: string | undefined;
  expiresAt?: Date | null | undefined;
}): Promise<void> {
  const { sendBulkReadyEmail } = await import("@/lib/emails/sendBulkReady");
  await sendBulkReadyEmail(args);
}

export async function sendExportFailedEmail(args: {
  to: string;
  exportTitle: string;
  downloadsUrl: string;
  jobId?: string | undefined;
}): Promise<void> {
  const { sendBulkFailedEmail } = await import("@/lib/emails/sendBulkFailed");
  await sendBulkFailedEmail(args);
}
