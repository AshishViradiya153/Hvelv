import "server-only";

import { and, db, eq, or, type DbOrTx, type MemberRole } from "@hvelv/db";
import { dataRoom, document, node } from "@hvelv/db/schema";

import { isAdmin, isOwner } from "@/features/auth/shared/roles";
import { notPersonalOnlySql } from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import { getMemberRole as getActorRoleForUser } from "@/lib/api/roleHolders";
import { advisoryXactLock } from "@/lib/db/advisoryLock";

export interface OwnedContentSummary {
  documents: number;
  folders: number;
  datarooms: number;
  dataroomFolders: number;
}

async function resolveOrgMember(organizationId: string, memberId: string) {
  const member = await db.query.Member.findFirst({
    columns: { id: true, userId: true, role: true },
    where: { id: memberId, organizationId },
  });
  if (!member) {
    throw new ApiError({ code: "not_found", message: "Member not found" });
  }
  return member;
}

/** The one ownership-transfer tx body, shared by member and org transfer; callers keep their own guards/locks. */
export async function transferOwnedContentTx(
  tx: DbOrTx,
  args: {
    organizationId: string;
    fromUserId: string;
    toUserId: string;
  },
): Promise<void> {
  const { organizationId } = args;
  await tx
    .update(document)
    .set({ ownerId: args.toUserId, updatedAt: new Date() })
    .where(
      and(
        eq(document.organizationId, organizationId),
        eq(document.ownerId, args.fromUserId),
        notPersonalOnlySql(tx, organizationId),
      ),
    );
  // Both attribution fields move together: ownerId-only or
  // createdBy-only updates strand a stale user FK (the removal path and
  // this primitive previously diverged exactly here).
  await tx
    .update(node)
    .set({
      ownerId: args.toUserId,
      createdBy: args.toUserId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(node.organizationId, organizationId),
        or(
          eq(node.createdBy, args.fromUserId),
          eq(node.ownerId, args.fromUserId),
        ),
        eq(node.spaceType, "LIBRARY"),
      ),
    );
  await tx
    .update(dataRoom)
    .set({ ownerId: args.toUserId, updatedAt: new Date() })
    .where(
      and(
        eq(dataRoom.organizationId, organizationId),
        eq(dataRoom.ownerId, args.fromUserId),
      ),
    );
  // Room placements carry organizationId directly - no room join needed.
  await tx
    .update(node)
    .set({
      ownerId: args.toUserId,
      createdBy: args.toUserId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(node.organizationId, organizationId),
        or(
          eq(node.createdBy, args.fromUserId),
          eq(node.ownerId, args.fromUserId),
        ),
        eq(node.spaceType, "DATAROOM"),
      ),
    );
}

export async function getOwnedContentSummary(
  organizationId: string,
  memberId: string,
): Promise<OwnedContentSummary & { memberUserId: string }> {
  const member = await resolveOrgMember(organizationId, memberId);
  const userId = member.userId;

  const [documents, folders, datarooms, dataroomFolders] = await Promise.all([
    db.$count(
      document,
      and(
        eq(document.organizationId, organizationId),
        eq(document.ownerId, userId),
        notPersonalOnlySql(db, organizationId),
      ),
    ),
    db.$count(
      node,
      and(
        eq(node.organizationId, organizationId),
        eq(node.createdBy, userId),
        eq(node.spaceType, "LIBRARY"),
      ),
    ),
    db.$count(
      dataRoom,
      and(
        eq(dataRoom.organizationId, organizationId),
        eq(dataRoom.ownerId, userId),
      ),
    ),
    db.$count(
      node,
      and(
        eq(node.organizationId, organizationId),
        eq(node.createdBy, userId),
        eq(node.spaceType, "DATAROOM"),
      ),
    ),
  ]);

  return {
    documents,
    folders,
    datarooms,
    dataroomFolders,
    memberUserId: userId,
  };
}

export async function transferOwnedContent(params: {
  organizationId: string;
  actorUserId: string;
  role: MemberRole | null;
  memberId: string;
  targetMemberId: string;
}): Promise<{ transferred: OwnedContentSummary }> {
  const [source, target] = await Promise.all([
    resolveOrgMember(params.organizationId, params.memberId),
    resolveOrgMember(params.organizationId, params.targetMemberId),
  ]);

  if (source.id === target.id) {
    throw new ApiError({
      code: "bad_request",
      message: "Source and target members must be different",
    });
  }

  const sourceRole = await getActorRoleForUser(
    db,
    params.organizationId,
    source.userId,
  );
  if (
    sourceRole === "owner" ||
    source.role === "owner" ||
    !isAdmin(params.role) ||
    (sourceRole === "admin" && !isOwner(params.role))
  ) {
    throw new ApiError({
      code: "forbidden",
      message: "You cannot manage members at or above your own role",
    });
  }

  const summary = await getOwnedContentSummary(
    params.organizationId,
    params.memberId,
  );

  await db.transaction(async (tx) => {
    // Re-resolve authority UNDER the assign-role lock: pre-tx checks alone
    // are TOCTOU (a mid-flight demotion must not still transfer content).
    await advisoryXactLock(tx, `assign-role:${params.organizationId}`);
    const freshActor = await getActorRoleForUser(
      tx,
      params.organizationId,
      params.actorUserId,
    );
    const freshSource = await getActorRoleForUser(
      tx,
      params.organizationId,
      source.userId,
    );
    if (
      !isAdmin(freshActor) ||
      freshSource === "owner" ||
      source.role === "owner" ||
      (freshSource === "admin" && !isOwner(freshActor))
    ) {
      throw new ApiError({
        code: "forbidden",
        message: "You cannot manage members at or above your own role",
      });
    }
    const liveSource = await tx.query.Member.findFirst({
      columns: { id: true },
      where: { id: params.memberId, organizationId: params.organizationId },
    });
    const liveTarget = await tx.query.Member.findFirst({
      columns: { id: true },
      where: {
        id: params.targetMemberId,
        organizationId: params.organizationId,
      },
    });
    if (!liveSource || !liveTarget) {
      throw new ApiError({
        code: "conflict",
        message: "Source or target member is no longer available",
      });
    }
    await transferOwnedContentTx(tx, {
      organizationId: params.organizationId,
      fromUserId: source.userId,
      toUserId: target.userId,
    });
  });

  return { transferred: summary };
}
