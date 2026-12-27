import "server-only";

import { randomBytes } from "node:crypto";
import { waitUntil } from "@vercel/functions";

import { db, eq, inArray, type MemberRole } from "@hvelv/db";
import { Invitation, Member, Notification } from "@hvelv/db/schema";
import { EMAIL_REGEX } from "@hvelv/shared/lib/recipientEmails";

import {
  alertOrgKeysOfMember,
  deleteMemberKeys,
  downgradeMemberKeys,
} from "@/features/auth/server/api-key/management";
import { sendInvitationEmail } from "@/features/auth/server/core/authEmail";
import {
  clearRemovedOrg,
  finalizeMemberRemoval,
} from "@/features/auth/server/session/core/orgSession";
import { invalidateMembership } from "@/features/auth/server/session/gateway/membershipCache";
import { isAdmin, isOwner } from "@/features/auth/shared/roles";
import {
  invitationSlots,
  seatCountsTx,
} from "@/features/billing/server/subscriptions/seatCounts";
import { ApiError } from "@/lib/api/errors";
import { getMemberRole } from "@/lib/api/roleHolders";
import { transferOwnedContentTx } from "@/lib/api/session/contentTransfer.service";
import { sha256Hex } from "@/lib/crypto/sha256";
import { advisoryXactLock } from "@/lib/db/advisoryLock";
import { andAll } from "@/lib/db/sqlPredicates";
import { defined } from "@/lib/defined";
import { purgePersonalSpace } from "@/lib/deletion/personalCleanup";
import { invalidateInviteCache } from "@/lib/proxy/inviteRedirect";
import { deleteDocFiles } from "@/lib/storage/deleteDocFiles";
import { queueSeatQuantitySync } from "@/lib/trigger/queueSeatQuantitySync";
import { emitWebhook } from "@/lib/webhooks/emit";

const INVITATION_TTL_MS = 48 * 60 * 60 * 1000;

export type MemberActor = {
  organizationId: string;
  userId: string | null;
  role?: MemberRole | undefined;
  apiKeyId?: string | null | undefined;
  transport?: "session" | "bearer" | undefined;
};

/** Only "member" and "admin" can be invited; "owner" is transferred, never invited. */
function parseInvitableRole(value: unknown): "member" | "admin" {
  if (value === undefined || value === null || value === "member")
    return "member";
  if (value === "admin") return "admin";
  throw new ApiError({
    code: "bad_request",
    message: "Invalid role. Choose member or admin.",
  });
}

/** Fresh actor role under the assignment lock. */
async function freshActorRole(
  client: typeof db | import("@hvelv/db").DbOrTx,
  organizationId: string,
  actor: MemberActor,
): Promise<MemberRole | null> {
  return (
    actor.role ??
    (actor.userId ? getMemberRole(client, organizationId, actor.userId) : null)
  );
}

export async function inviteMember(
  actor: MemberActor,
  body: Record<string, unknown>,
) {
  const email =
    typeof body["email"] === "string"
      ? String(body["email"]).trim().toLowerCase()
      : "";
  if (!EMAIL_REGEX.test(email)) {
    throw new ApiError({
      code: "bad_request",
      message: "Enter a valid email address",
    });
  }
  const targetRole = parseInvitableRole(body["role"]);
  const inviteToken = randomBytes(32).toString("base64url");
  const inviteTokenHash = sha256Hex(inviteToken);
  const organization = await db.query.Organization.findFirst({
    columns: { id: true, name: true, slug: true },
    where: { id: actor.organizationId },
  });
  if (!organization) {
    throw new ApiError({
      code: "not_found",
      message: "Organization not found",
    });
  }
  const existingUser = await db.query.User.findFirst({
    columns: { id: true },
    where: { email },
  });
  if (existingUser) {
    const alreadyMember = await db.query.Member.findFirst({
      columns: { id: true },
      where: {
        organizationId: actor.organizationId,
        userId: existingUser.id,
      },
    });
    if (alreadyMember) {
      throw new ApiError({
        code: "conflict",
        message: "User is already a member of this organization",
      });
    }
  }

  const [invitation] = await db.transaction(async (tx) => {
    await advisoryXactLock(tx, `invite:${actor.organizationId}`);
    await advisoryXactLock(tx, `assign-role:${actor.organizationId}`);
    const currentRole = await freshActorRole(tx, actor.organizationId, actor);
    if (
      !isAdmin(currentRole) ||
      (targetRole === "admin" && !isOwner(currentRole))
    ) {
      throw new ApiError({
        code: "forbidden",
        message: "You do not have permission to invite members with this role",
      });
    }
    await tx
      .delete(Invitation)
      .where(
        andAll(
          eq(Invitation.organizationId, actor.organizationId),
          eq(Invitation.email, email),
          eq(Invitation.status, "pending"),
        ),
      );

    const caps = await seatCountsTx(tx, actor.organizationId);
    if (invitationSlots(caps) <= 0) {
      throw new ApiError({
        code: "exceeded_limit",
        message:
          "Invitations are unavailable. Subscribe or restore access to invite members.",
      });
    }

    const [row] = await tx
      .insert(Invitation)
      .values({
        organizationId: actor.organizationId,
        email,
        role: targetRole,
        tokenHash: inviteTokenHash,
        status: "pending",
        expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
        inviterId: actor.userId ?? "",
      })
      .returning({
        id: Invitation.id,
        email: Invitation.email,
        role: Invitation.role,
        status: Invitation.status,
        expiresAt: Invitation.expiresAt,
        createdAt: Invitation.createdAt,
      });
    await emitWebhook({
      tx,
      organizationId: actor.organizationId,
      operation: { object: "member", action: "invited" },
      record: {
        organization_id: actor.organizationId,
        member: { invitation_id: row?.id ?? "", email, role: targetRole },
      },
      userId: actor.userId ?? undefined,
    });
    return [defined(row)];
  });

  waitUntil(
    queueSeatQuantitySync(actor.organizationId).catch((error: unknown) =>
      console.error("Seat sync after invite failed", error),
    ),
  );
  const inviter = actor.userId
    ? await db.query.User.findFirst({
        columns: { name: true, email: true },
        where: { id: actor.userId },
      })
    : null;
  try {
    await invalidateInviteCache(email);
  } catch (error) {
    console.error("[members] invite cache invalidation failed:", error);
  }
  try {
    await sendInvitationEmail({
      id: invitation.id,
      email,
      inviter: {
        user: {
          name: inviter?.name ?? "Hvelv admin",
          email: inviter?.email ?? "",
        },
      },
      organization: { id: organization.id, name: organization.name },
      role: targetRole,
      token: inviteToken,
    });
  } catch (error) {
    console.error("[members] invitation created but email failed:", error);
    return {
      invitation: {
        id: invitation.id,
        email: invitation.email,
        role: invitation.role,
        status: invitation.status,
        expires_at: invitation.expiresAt.toISOString(),
        created_at: invitation.createdAt.toISOString(),
      },
      warning: "invitation_created_email_failed",
    };
  }
  return {
    invitation: {
      id: invitation.id,
      email: invitation.email,
      role: invitation.role,
      status: invitation.status,
      expires_at: invitation.expiresAt.toISOString(),
      created_at: invitation.createdAt.toISOString(),
    },
  };
}

export async function updateMemberRole(
  actor: MemberActor,
  memberId: string,
  body: Record<string, unknown>,
) {
  const member = await db.query.Member.findFirst({
    where: { id: memberId, organizationId: actor.organizationId },
  });
  if (!member) {
    throw new ApiError({ code: "not_found", message: "Member not found" });
  }
  const rawRole = body["role"];
  if (rawRole !== "member" && rawRole !== "admin" && rawRole !== "owner") {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid role. Choose owner, admin, or member.",
    });
  }
  const targetRole: MemberRole = rawRole;
  if (member.userId === actor.userId) {
    throw new ApiError({
      code: "forbidden",
      message: "You cannot change your own role",
    });
  }
  if (member.role === "owner" || targetRole === "owner") {
    throw new ApiError({
      code: "forbidden",
      message: "Owner role can only be changed through ownership transfer",
    });
  }
  const currentRole = await freshActorRole(db, actor.organizationId, actor);
  if (!currentRole) {
    throw new ApiError({
      code: "forbidden",
      message: "You do not have permission to manage roles",
    });
  }
  // Only the owner changes roles of admins or assigns owner.
  if (
    !isOwner(currentRole) &&
    (member.role === "admin" || !isAdmin(currentRole))
  ) {
    throw new ApiError({
      code: "forbidden",
      message: "Only the organization owner can change this member's role",
    });
  }

  await db.transaction(async (tx) => {
    await advisoryXactLock(tx, `assign-role:${actor.organizationId}`);
    const freshRole = await freshActorRole(tx, actor.organizationId, actor);
    const freshMember = await tx.query.Member.findFirst({
      where: { id: memberId, organizationId: actor.organizationId },
    });
    if (!freshRole || !freshMember || freshMember.role === "owner") {
      throw new ApiError({
        code: "forbidden",
        message: "You do not have permission to change this member's role",
      });
    }
    if (!isOwner(freshRole) && freshMember.role === "admin") {
      throw new ApiError({
        code: "forbidden",
        message: "Only the organization owner can change this member's role",
      });
    }
    await tx
      .update(Member)
      .set({ role: targetRole })
      .where(eq(Member.id, memberId));
    await downgradeMemberKeys(tx, actor.organizationId, member.userId);
  });

  if (member.role === "admin" && targetRole === "member") {
    waitUntil(
      alertOrgKeysOfMember(
        actor.organizationId,
        member.userId,
        "demoted",
      ).catch((error: unknown) =>
        console.error("Org API key review alert failed", error),
      ),
    );
  }
  await invalidateMembership({
    userId: member.userId,
    organizationId: actor.organizationId,
  });
  try {
    const { emit, notifyMemberRoleChanged } =
      await import("@/features/notifications/server/emitters");
    waitUntil(
      emit("member:role", () =>
        notifyMemberRoleChanged(
          actor.organizationId,
          member.userId,
          targetRole,
          actor.userId,
        ),
      ),
    );
  } catch (error) {
    console.error("Failed to notify member role changed:", error);
  }
  return {
    member: {
      id: member.id,
      role: targetRole,
      user_id: member.userId,
    },
  };
}

/** Peer-admin + hierarchy removal authority. Called twice: fast-fail and under lock. */
function assertCanRemoveMember(
  actorRole: MemberRole | null,
  targetRole: MemberRole | null,
): void {
  if (!isOwner(actorRole) && targetRole && isAdmin(targetRole)) {
    throw new ApiError({
      code: "forbidden",
      message: "Only the organization owner can remove this member",
    });
  }
  if (!isAdmin(actorRole)) {
    throw new ApiError({
      code: "forbidden",
      message: "You do not have permission to remove this member",
    });
  }
}

export async function removeMember(actor: MemberActor, memberId: string) {
  const member = await db.query.Member.findFirst({
    where: { id: memberId, organizationId: actor.organizationId },
  });
  if (!member) {
    throw new ApiError({ code: "not_found", message: "Member not found" });
  }
  if (member.role === "owner") {
    throw new ApiError({
      code: "forbidden",
      message: "The owner cannot be removed",
    });
  }
  // Bearer actors never get the self-leave bypass.
  const isSelfRemoval = Boolean(
    actor.userId &&
    member.userId === actor.userId &&
    actor.transport !== "bearer",
  );
  if (!isSelfRemoval) {
    assertCanRemoveMember(
      await freshActorRole(db, actor.organizationId, actor),
      member.role as MemberRole,
    );
  }
  const removedOrganizationId = actor.organizationId;
  const userId = member.userId;
  const purgedPersonalDocs = await db.transaction(async (tx) => {
    await advisoryXactLock(tx, `assign-role:${removedOrganizationId}`);
    const freshMember = await tx.query.Member.findFirst({
      where: { id: memberId, organizationId: removedOrganizationId },
    });
    if (!freshMember || freshMember.role === "owner") {
      throw new ApiError({
        code: "forbidden",
        message: "The owner cannot be removed",
      });
    }
    if (!isSelfRemoval) {
      assertCanRemoveMember(
        await freshActorRole(tx, actor.organizationId, actor),
        freshMember.role as MemberRole,
      );
    }
    // Last-admin invariant: owner counts as an admin too.
    if (freshMember.role === "admin") {
      const adminUserIds = await tx
        .select({ userId: Member.userId })
        .from(Member)
        .where(
          andAll(
            eq(Member.organizationId, removedOrganizationId),
            inArray(Member.role, ["owner", "admin"]),
          ),
        );
      if (new Set(adminUserIds.map((r) => r.userId)).size <= 1) {
        throw new ApiError({
          code: "forbidden",
          message:
            "You cannot remove the last administrator. Assign another administrator first.",
        });
      }
    }

    const purgedDocs = await purgePersonalSpace(
      tx,
      removedOrganizationId,
      userId,
    );

    // Reassign owned content to a LIVE owner; fail closed if none.
    const [owner] = await tx
      .select({ userId: Member.userId })
      .from(Member)
      .where(
        andAll(
          eq(Member.organizationId, removedOrganizationId),
          eq(Member.role, "owner"),
        ),
      )
      .limit(1);
    const ownerUserId = owner?.userId;
    if (!ownerUserId) {
      throw new ApiError({
        code: "conflict",
        message: "Organization has no owner to receive this member's content",
      });
    }
    if (ownerUserId !== userId) {
      await transferOwnedContentTx(tx, {
        organizationId: removedOrganizationId,
        fromUserId: userId,
        toUserId: ownerUserId,
      });
    }

    await tx
      .delete(Notification)
      .where(
        andAll(
          eq(Notification.organizationId, removedOrganizationId),
          eq(Notification.userId, userId),
        ),
      );
    await tx
      .delete(Member)
      .where(
        andAll(
          eq(Member.id, memberId),
          eq(Member.organizationId, removedOrganizationId),
        ),
      );
    await deleteMemberKeys(tx, removedOrganizationId, userId);
    await clearRemovedOrg(tx, userId, removedOrganizationId);
    await emitWebhook({
      tx,
      organizationId: removedOrganizationId,
      operation: { object: "member", action: "removed" },
      record: {
        organization_id: removedOrganizationId,
        member: {
          id: userId,
          role: freshMember.role as "owner" | "admin" | "member",
        },
      },
      userId: actor.userId,
    });
    return purgedDocs;
  });

  waitUntil(
    queueSeatQuantitySync(removedOrganizationId).catch((error: unknown) =>
      console.error("Seat sync after member removal failed", error),
    ),
  );
  waitUntil(
    alertOrgKeysOfMember(removedOrganizationId, userId, "removed").catch(
      (error: unknown) =>
        console.error("Org API key review alert failed", error),
    ),
  );
  if (purgedPersonalDocs.length > 0) {
    await deleteDocFiles(removedOrganizationId, purgedPersonalDocs).catch(
      (error: unknown) => {
        console.error("Failed to delete personal documents", error);
      },
    );
  }
  await finalizeMemberRemoval({
    userId,
    organizationId: removedOrganizationId,
  }).catch((error: unknown) =>
    console.error("Member removal finalization failed", {
      userId,
      organizationId: removedOrganizationId,
      error,
    }),
  );
  return { removed: true };
}
