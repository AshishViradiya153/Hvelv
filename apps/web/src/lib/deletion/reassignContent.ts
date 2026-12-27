import "server-only";

import { and, asc, db, eq } from "@hvelv/db";
import { Member } from "@hvelv/db/schema";

import { transferOwnedContentTx } from "@/lib/api/session/contentTransfer.service";

/** Move deleted user's shared content to each org's live owner (Member.role authoritative). */
export async function reassignContent(userId: string): Promise<void> {
  const memberRows = await db.query.Member.findMany({
    columns: { organizationId: true },
    where: { userId },
  });

  const organizationIds = [
    ...new Set(memberRows.map((row) => row.organizationId)),
  ];

  for (const organizationId of organizationIds) {
    const [owner] = await db
      .select({ userId: Member.userId })
      .from(Member)
      .where(
        and(
          eq(Member.organizationId, organizationId),
          eq(Member.role, "owner"),
        ),
      )
      .orderBy(asc(Member.createdAt))
      .limit(1);
    const ownerId = owner?.userId;
    if (!ownerId || ownerId === userId) {
      throw new Error(
        `Cannot reassign content: organization ${organizationId} has no owner`,
      );
    }

    await db.transaction(async (tx) => {
      await transferOwnedContentTx(tx, {
        organizationId,
        fromUserId: userId,
        toUserId: ownerId,
      });
    });
  }

  const leftoverRoom = await db.query.dataRoom.findFirst({
    columns: { id: true },
    where: { ownerId: userId },
  });
  if (leftoverRoom) {
    throw new Error("Cannot delete user: still owns a dataroom");
  }
}
