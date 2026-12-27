import "server-only";

import { hashEmailAnchor } from "@/lib/emails/keys";

export type InviteAuditAction =
  | "campaign_created"
  | "campaign_updated"
  | "campaign_sent"
  | "campaign_send_failed"
  | "campaign_scheduled"
  | "campaign_schedule_failed"
  | "recipient_sent"
  | "recipient_resent"
  | "recipient_reminded"
  | "recipient_send_failed"
  | "recipient_revoked"
  | "recipient_expired";

export function logInviteAudit(event: {
  action: InviteAuditAction;
  organizationId?: string | null | undefined;
  campaignId?: string | null | undefined;
  recipientId?: string | null | undefined;
  linkId?: string | null | undefined;
  email?: string | null | undefined;
  detail?: string | null | undefined;
}): void {
  // Append-only seam. Never throws: audit must not break delivery.
  try {
    const { email, ...rest } = event;
    console.warn(
      "[invite-audit]",
      JSON.stringify({
        at: new Date().toISOString(),
        ...rest,
        // Logs are not an audit sink: keep only a stable, non-reversible id.
        ...(email ? { emailHash: hashEmailAnchor(email) } : {}),
      }),
    );
  } catch {
    // ignore
  }
}
