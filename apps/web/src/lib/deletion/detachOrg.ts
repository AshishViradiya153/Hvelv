import "server-only";

import { db, eq } from "@hvelv/db";
import { Member } from "@hvelv/db/schema";

import { clearRemovedOrg } from "@/features/auth/server/session/core/orgSession";
import { invalidateOrgMembers } from "@/features/auth/server/session/gateway/membershipCache";
import { invalidateOrgRefs } from "@/features/content/server/queries/org/listOrganizationsForUser";
import { mapWithConcurrency } from "@/lib/async/mapWithConcurrency";

/** Repoint sessions that referenced the deleted org at another membership (or null). */
async function clearOrgSessionPointers(organizationId: string): Promise<void> {
  const [sessions, users] = await Promise.all([
    db.query.Session.findMany({
      columns: { userId: true },
      where: { activeOrganizationId: organizationId },
    }),
    db.query.User.findMany({
      columns: { id: true },
      where: { lastActiveOrganizationId: organizationId },
    }),
  ]);

  const userIds = new Set<string>([
    ...sessions.map((session) => session.userId),
    ...users.map((user) => user.id),
  ]);

  await mapWithConcurrency([...userIds], 16, (userId) =>
    clearRemovedOrg(db, userId, organizationId),
  );
}

export async function detachOrg(organizationId: string): Promise<void> {
  const [org, members] = await Promise.all([
    db.query.Organization.findFirst({
      columns: { slug: true },
      where: { id: organizationId },
    }),
    db.query.Member.findMany({
      columns: { userId: true },
      where: { organizationId },
    }),
  ]);

  await invalidateOrgMembers({
    userIds: members.map((m) => m.userId),
    organizationId,
    slug: org?.slug,
  });

  // Direct DB deletes bypass better-auth's member.delete hook, so the proxy
  // org-refs cache must be invalidated here explicitly.
  await mapWithConcurrency(members, 16, (m) => invalidateOrgRefs(m.userId));

  // Memberships go first so the pointer reset can only pick a still-valid org.
  await db.delete(Member).where(eq(Member.organizationId, organizationId));
  await clearOrgSessionPointers(organizationId);
}
