import "server-only";

import { and, eq, ne, type DbOrTx } from "@hvelv/db";
import { Session, User } from "@hvelv/db/schema";

import { invalidateMembership } from "@/features/auth/server/session/gateway/membershipCache";
import { invalidateOrgRefs } from "@/features/content/server";
import { andAll } from "@/lib/db/sqlPredicates";

export async function clearRemovedOrg(
  client: DbOrTx,
  userId: string,
  removedOrganizationId: string,
): Promise<void> {
  const [user, nextMember] = await Promise.all([
    client.query.User.findFirst({
      columns: { lastActiveOrganizationId: true },
      where: { id: userId },
    }),
    client.query.Member.findFirst({
      columns: { organizationId: true },
      // The removed org must never win the "next active org" fallback.
      where: {
        RAW: (t) =>
          andAll(
            eq(t.userId, userId),
            ne(t.organizationId, removedOrganizationId),
          ),
      },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  const nextOrganizationId = nextMember?.organizationId ?? null;

  const updates: Promise<unknown>[] = [
    client
      .update(Session)
      .set({ activeOrganizationId: nextOrganizationId })
      .where(
        and(
          eq(Session.userId, userId),
          eq(Session.activeOrganizationId, removedOrganizationId),
        ),
      ),
  ];

  if (user?.lastActiveOrganizationId === removedOrganizationId) {
    updates.push(
      client
        .update(User)
        .set({ lastActiveOrganizationId: nextOrganizationId })
        .where(eq(User.id, userId)),
    );
  }

  await Promise.all(updates);
}

export async function finalizeMemberRemoval(args: {
  userId: string;
  organizationId: string;
  slug?: string | null | undefined;
}): Promise<void> {
  await invalidateMembership({
    userId: args.userId,
    organizationId: args.organizationId,
    slug: args.slug,
  });
  await invalidateOrgRefs(args.userId);
}
