import type { MemberRole } from "@hvelv/db/enums";

/* Billing permission helpers: single source of truth for client and server. */

import { isAdmin } from "@/features/auth";

export function canManageBilling(role: MemberRole | null | undefined): boolean {
  return isAdmin(role);
}
