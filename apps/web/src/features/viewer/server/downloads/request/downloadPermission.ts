import type { MemberRole } from "@hvelv/db";

import { isAdmin } from "@/features/auth";

/** Contacts exports are admin-only; other downloads are member-level. */
export function hasDownloadPermission(
  role: MemberRole | null | undefined,
  scopeType: string | null | undefined,
): boolean {
  return scopeType === "CONTACTS_EXPORT" ? isAdmin(role) : true;
}
