import "server-only";

import { and, db, eq, ilike } from "@hvelv/db";
import { Member, User } from "@hvelv/db/schema";
import { escapeLikePattern } from "@hvelv/shared/lib/escapeLike";

export async function ownerUserIdFromSession(
  organizationId: string,
  sessionUserId: string,
): Promise<string | null> {
  const member = await db.query.Member.findFirst({
    columns: { id: true },
    where: { organizationId, userId: sessionUserId },
  });
  return member ? sessionUserId : null;
}

export async function ownerUserIdFromEmail(
  organizationId: string,
  email: string,
): Promise<string | null> {
  const trimmed = email.trim();
  if (!trimmed) return null;
  const [member] = await db
    .select({ userId: Member.userId })
    .from(Member)
    .innerJoin(User, eq(Member.userId, User.id))
    .where(
      and(
        eq(Member.organizationId, organizationId),
        ilike(User.email, escapeLikePattern(trimmed)),
      ),
    )
    .limit(1);
  return member?.userId ?? null;
}
