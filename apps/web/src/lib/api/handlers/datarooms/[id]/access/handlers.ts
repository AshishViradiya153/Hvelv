import { and, db, eq, type MemberRole } from "@hvelv/db";

import { isAdmin, isOwner } from "@/features/auth";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import { getAccess as fetchDataroomAccess } from "@/features/datarooms/server/queries/access";
import { lockWritableRoomTx } from "@/features/datarooms/server/rooms/roomLocks";
import { parseAccessListParams } from "@/features/datarooms/shared/access/accessList";
import { auditMemberAccess } from "@/lib/audit/dataroomAdminAudit";

import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { waitUntil } from "@vercel/functions";
import { z } from "zod";

import { dataRoomExcludedMember, Notification } from "@hvelv/db/schema";
import { userIdSchema } from "@hvelv/shared/lib/ids";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { resolveRoomForApiActor } from "@/lib/api/dataroomOwnership";
import { ApiError } from "@/lib/api/errors";
import { getActorRoleForUser } from "@/lib/api/roleHolders";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { readJsonBody } from "@/lib/api/utils";

interface DataroomAccessRouteParams extends RouteParams {
  id: string;
}

export async function getAccessCore(
  request: NextRequest,
  args: {
    organizationId: string;
    userId: string;
    userEmail: string;
    role: MemberRole;
  },
  params: DataroomAccessRouteParams,
) {
  const listParams = parseAccessListParams(request.nextUrl.searchParams);

  const result = await fetchDataroomAccess({
    dataroomId: params.id,
    organizationId: args.organizationId,
    ...listParams,
  });

  return result;
}

const updateAccessBodySchema = z.object({
  userId: userIdSchema,
  action: z.enum(["exclude", "restore"]),
});

export async function updateDataroomAccessCore(
  request: NextRequest,
  args: {
    organizationId: string;
    userId: string;
    userEmail: string;
    role: MemberRole;
  },
  params: DataroomAccessRouteParams,
) {
  const dataroomId = params.id;
  const organizationId = args.organizationId;
  const actorRole = args.role;

  const { userId: targetUserId, action } = updateAccessBodySchema.parse(
    await readJsonBody(request),
  );

  const room = await db.query.dataRoom.findFirst({
    columns: { isArchived: true },
    where: { id: dataroomId, organizationId },
  });
  if (!room) {
    throw new ApiError({ code: "not_found", message: "Data room not found" });
  }
  if (room.isArchived) {
    throw new ApiError({
      code: "conflict",
      message: "Archived data rooms are read-only",
    });
  }

  const targetMember = await db.query.Member.findFirst({
    columns: { role: true },
    where: { organizationId, userId: targetUserId },
    with: {
      User: {
        columns: { id: true, name: true, email: true },
      },
    },
  });

  if (!targetMember?.User) {
    throw new ApiError({
      code: "not_found",
      message: "Member not found",
    });
  }

  // Hierarchy on the role system, not the mirror: the OWNER is never
  // manageable, and non-ALL-scope actors cannot touch ALL-scope members.
  const targetActorRole = await getActorRoleForUser(
    db,
    organizationId,
    targetUserId,
  ).catch(() => null);
  if (
    !targetActorRole ||
    isOwner(targetActorRole) ||
    (!isAdmin(actorRole) && contentScopeForRole(targetActorRole) === "ALL")
  ) {
    throw new ApiError({
      code: "forbidden",
      message: "You cannot change this member's access",
    });
  }
  // Restore stays allowed so legacy rows can still be cleaned up.
  if (
    action === "exclude" &&
    contentScopeForRole(targetActorRole) !== "SHARED"
  ) {
    throw new ApiError({
      code: "forbidden",
      message:
        "This member's access is set by their role, not by room membership",
    });
  }

  const targetUser = targetMember.User;
  let restoreEpoch: string | null = null;

  if (action === "exclude") {
    const existingExclusion = await db.query.dataRoomExcludedMember.findFirst({
      columns: { userId: true },
      where: { dataRoomId: dataroomId, userId: targetUserId },
    });

    if (existingExclusion) {
      return { success: true };
    }

    await db.transaction(async (tx) => {
      await lockWritableRoomTx(tx, dataroomId, organizationId);
      await tx
        .insert(dataRoomExcludedMember)
        .values({
          dataRoomId: dataroomId,
          userId: targetUserId,
        })
        .onConflictDoNothing();
      // Revocation purges the member's room feed rows in the same tx; the
      // access-changed notice emitted afterwards carries dataRoomId=null
      // and survives.
      await tx
        .delete(Notification)
        .where(
          and(
            eq(Notification.organizationId, organizationId),
            eq(Notification.userId, targetUserId),
            eq(Notification.dataRoomId, dataroomId),
          ),
        );
    });
  } else {
    // Capture the exclusion cycle timestamp before the row disappears:
    // it epochs the restore notification so exclude->restore->exclude->
    // restore re-notifies on the second restore too.
    restoreEpoch = await db.transaction(async (tx) => {
      await lockWritableRoomTx(tx, dataroomId, organizationId);
      const deleted = await tx
        .delete(dataRoomExcludedMember)
        .where(
          and(
            eq(dataRoomExcludedMember.dataRoomId, dataroomId),
            eq(dataRoomExcludedMember.userId, targetUserId),
          ),
        )
        .returning({ createdAt: dataRoomExcludedMember.createdAt });
      return deleted[0]
        ? String(new Date(deleted[0].createdAt).getTime())
        : null;
    });
    if (!restoreEpoch) {
      return { success: true };
    }
  }

  auditMemberAccess({
    organizationId,
    dataRoomId: dataroomId,
    user: {
      id: args.userId,
      email: args.userEmail,
      name: args.userEmail,
    },
    req: request,
    targetUser,
    change: action,
  });

  const { emit } = await import("@/features/notifications/server/emitters");
  const { notifyRoomAccessChanged } =
    await import("@/features/notifications/server/emitters");
  waitUntil(
    emit("room:access", () =>
      notifyRoomAccessChanged({
        organizationId,
        dataRoomId: dataroomId,
        targetUserId,
        action,
        actorUserId: args.userId,
        epoch: restoreEpoch ?? undefined,
      }),
    ),
  );

  return { success: true };
}

export async function getAccessV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  // Narrowed keys cannot enumerate the org roster, even for a room they can
  // see; session and org-level actors are still room-scoped below.
  assertOrgScoped(actor);
  await resolveRoomForApiActor(actor, routeParam(params, "id"));
  return NextResponse.json(
    await getAccessCore(
      request,
      {
        organizationId: context.organizationId,
        userId: actor.userId,
        userEmail: context.userEmail,
        role: actor.role,
      },
      {
        ...params,
        id: routeParam(params, "id"),
      },
    ),
  );
}

export async function updateDataroomAccessV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  await resolveRoomForApiActor(actor, routeParam(params, "id"));
  return NextResponse.json(
    await updateDataroomAccessCore(
      request,
      {
        organizationId: context.organizationId,
        userId: actor.userId,
        userEmail: context.userEmail,
        role: actor.role,
      },
      {
        ...params,
        id: routeParam(params, "id"),
      },
    ),
  );
}
