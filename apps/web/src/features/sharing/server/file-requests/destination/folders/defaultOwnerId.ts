import "server-only";

import { and, db, eq, inArray } from "@hvelv/db";
import { Member } from "@hvelv/db/schema";

/** Default content owner: an OWNER-role holder, else an ADMIN-role holder. */
export async function getDefaultOwnerId(
  organizationId: string,
): Promise<string | null> {
  for (const role of ["owner", "admin"] as const) {
    const [holder] = await db
      .select({ userId: Member.userId })
      .from(Member)
      .where(
        and(
          eq(Member.organizationId, organizationId),
          inArray(
            Member.role,
            role === "owner" ? ["owner"] : ["owner", "admin"],
          ),
        ),
      )
      .limit(1);
    if (holder?.userId) return holder.userId;
  }
  return null;
}
