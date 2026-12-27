import "server-only";

import { and, eq, inArray, type DbOrTx } from "@hvelv/db";
import { Member } from "@hvelv/db/schema";

export type HolderRole = "owner" | "admin" | "member";

/** Live role of an org member; null when membership does not exist. */
export async function getMemberRole(
  client: DbOrTx,
  organizationId: string,
  userId: string,
): Promise<HolderRole | null> {
  const [member] = await client
    .select({ role: Member.role })
    .from(Member)
    .where(
      and(eq(Member.organizationId, organizationId), eq(Member.userId, userId)),
    )
    .limit(1);
  return (member?.role as HolderRole | null) ?? null;
}

/** Ids of members holding at least `minRole` (default: admins and owners). */
export async function resolveRoleHolderIds(
  client: DbOrTx,
  organizationId: string,
  minRole: HolderRole = "admin",
): Promise<string[]> {
  const roles: HolderRole[] =
    minRole === "owner"
      ? ["owner"]
      : minRole === "admin"
        ? ["owner", "admin"]
        : ["owner", "admin", "member"];
  const rows = await client
    .select({ userId: Member.userId })
    .from(Member)
    .where(
      and(
        eq(Member.organizationId, organizationId),
        inArray(Member.role, roles),
      ),
    );
  return [...new Set(rows.map((r) => r.userId))];
}

export { getMemberRole as getActorRoleForUser };
