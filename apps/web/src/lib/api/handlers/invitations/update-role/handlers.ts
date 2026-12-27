import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { and, db, eq, gt } from "@hvelv/db";
import { Invitation, Member } from "@hvelv/db/schema";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { isAdmin, isOwner } from "@/features/auth/shared/roles";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { readJsonBody } from "@/lib/api/utils";
import { advisoryXactLock } from "@/lib/db/advisoryLock";

import { withPathInvitationId } from "../pathInvitationId";

const updateInviteRoleSchema = z
  .object({
    invitationId: z.uuid(),
    role: z.enum(["member", "admin"]),
  })
  .strict();

async function updateInvitationRoleCore(
  request: NextRequest,
  args: {
    organizationId: string;
    userId: string;
  },
) {
  const input = updateInviteRoleSchema.parse(await readJsonBody(request));

  const result = await db.transaction(async (tx) => {
    await advisoryXactLock(tx, `invite-role:${input.invitationId}`);
    await advisoryXactLock(tx, `assign-role:${args.organizationId}`);
    const invitation = await tx.query.Invitation.findFirst({
      columns: { id: true, role: true },
      where: {
        id: input.invitationId,
        organizationId: args.organizationId,
        status: "pending",
        expiresAt: { gt: new Date() },
      },
    });
    if (!invitation) {
      throw new ApiError({
        code: "not_found",
        message: "No pending invitation found",
      });
    }
    const [actor] = await tx
      .select({ role: Member.role })
      .from(Member)
      .where(
        and(
          eq(Member.organizationId, args.organizationId),
          eq(Member.userId, args.userId),
        ),
      )
      .limit(1);
    const role = actor?.role;
    if (
      !isAdmin(role as "owner" | "admin" | "member") ||
      (input.role === "admin" && !isOwner(role as "owner" | "admin" | "member"))
    ) {
      throw new ApiError({
        code: "forbidden",
        message: "You do not have permission to assign this role",
      });
    }
    if (invitation.role !== input.role) {
      const updated = await tx
        .update(Invitation)
        .set({ role: input.role })
        .where(
          and(
            eq(Invitation.id, invitation.id),
            eq(Invitation.organizationId, args.organizationId),
            eq(Invitation.status, "pending"),
            gt(Invitation.expiresAt, new Date()),
          ),
        )
        .returning({ id: Invitation.id });
      if (updated.length === 0) {
        throw new ApiError({
          code: "not_found",
          message: "No pending invitation found",
        });
      }
    }
    return { role: input.role };
  });

  return { success: true as const, role: result.role };
}

export async function updateInvitationRoleV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  assertOrgScoped(actorFromApiKey(context));
  const bodyRequest = await withPathInvitationId(
    request,
    routeParam(params, "id"),
  );
  const actor = actorFromApiKey(context);
  return NextResponse.json({
    data: await updateInvitationRoleCore(bodyRequest, {
      organizationId: context.organizationId,
      userId: actor.userId,
    }),
  });
}
