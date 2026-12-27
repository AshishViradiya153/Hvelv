import "server-only";

import type { InvitationRecipientStatus } from "@hvelv/db";

function statusRank(status: InvitationRecipientStatus): number {
  // Expiry never outranks engagement; revocation is terminal.
  const order: InvitationRecipientStatus[] = [
    "PENDING",
    "SENT",
    "EXPIRED",
    "CLICKED",
    "VIEWED",
    "UPLOADED",
    "REVOKED",
  ];
  return order.indexOf(status);
}

export function mergeStatus(
  current: InvitationRecipientStatus,
  next: InvitationRecipientStatus,
): InvitationRecipientStatus {
  if (current === "REVOKED") return current;
  if (current === "EXPIRED" && next === "SENT") return "SENT";
  if (current === "EXPIRED") return current;
  return statusRank(next) > statusRank(current) ? next : current;
}
