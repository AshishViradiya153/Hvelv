import "server-only";

import { sql, type DbOrTx, type SQL } from "@hvelv/db";

import { isAdmin } from "@/features/auth";
import { getMemberRole } from "@/lib/api/roleHolders";

/** Effective visibility of the reading actor inside one organization. */
export interface ReaderScope {
  /** Admins and owners bypass room exclusion. */
  allScope: boolean;
}

/** Feed/badge/bulk-write role scope; unresolved actors fail closed. */
export async function resolveReaderScope(
  tx: DbOrTx,
  organizationId: string,
  userId: string,
): Promise<ReaderScope> {
  try {
    const role = await getMemberRole(tx, organizationId, userId);
    return { allScope: isAdmin(role) };
  } catch {
    return { allScope: false };
  }
}

/** Excluded-room rows never reach the reader (admin/owner exempt). */
export function roomExclusionPredicate(userId: string): SQL {
  return sql`("dataRoomId" IS NULL OR NOT EXISTS (SELECT 1 FROM "dataRoomExcludedMember" e WHERE e."dataRoomId" = "Notification"."dataRoomId" AND e."userId" = ${userId}))`;
}

/** Bulk-write visibility; `TRUE` when unrestricted so it can follow `AND`. */
export function readerRoomPredicate(userId: string, scope: ReaderScope): SQL {
  const parts: SQL[] = [];
  if (!scope.allScope) parts.push(roomExclusionPredicate(userId));
  return parts.length > 0 ? sql.join(parts, sql` AND `) : sql`TRUE`;
}
